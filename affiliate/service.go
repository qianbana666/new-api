package affiliate

import (
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/operation_setting"

	"github.com/shopspring/decimal"
	"gorm.io/gorm"
)

// rebateCreateLock 串行化"首充判定 + 创建记录"，避免同一被邀请人并发到账时重复按首充计算
var rebateCreateLock sync.Mutex

// Init 注册到账事件钩子并启动自动审核后台任务，由 main.go 调用一次
func Init() {
	model.RegisterTopupSuccessHook(handleTopupSuccess)
	go autoAuditLoop()
}

// handleTopupSuccess 被邀请用户充值/兑换到账后生成返利记录
func handleTopupSuccess(evt model.TopupSuccessEvent) {
	s := GetSetting()
	if !s.Enabled || evt.QuotaAdded <= 0 {
		return
	}
	if !operation_setting.IsPaymentComplianceConfirmed() {
		return
	}
	if evt.SourceType == model.TopupSourceTypeRedemption && !s.RebateOnRedemption {
		return
	}
	invitee, err := model.GetUserById(evt.UserId, true)
	if err != nil || invitee == nil || invitee.InviterId == 0 {
		return
	}
	inviter, err := model.GetUserById(invitee.InviterId, true)
	if err != nil || inviter == nil || inviter.Status != common.UserStatusEnabled {
		return
	}

	rebateCreateLock.Lock()
	defer rebateCreateLock.Unlock()

	charged, err := hasNonRejectedRebate(evt.UserId)
	if err != nil {
		common.SysError("affiliate: 首充判定失败: " + err.Error())
		return
	}
	isFirst := !charged
	ratio := normalizeRatio(s.RepeatRebateRatio)
	if isFirst {
		ratio = normalizeRatio(s.FirstRebateRatio)
	}
	if ratio <= 0 {
		return
	}
	// 返利额度 = 到账额度 * 比例 / 100，向下取整
	rebateQuota := int(decimal.NewFromInt(int64(evt.QuotaAdded)).
		Mul(decimal.NewFromFloat(ratio)).
		Div(decimal.NewFromInt(100)).IntPart())
	if rebateQuota <= 0 {
		return
	}

	rebate := &Rebate{
		InviterId:   inviter.Id,
		InviteeId:   evt.UserId,
		SourceType:  evt.SourceType,
		SourceId:    evt.SourceId,
		BaseQuota:   evt.QuotaAdded,
		Ratio:       ratio,
		RebateQuota: rebateQuota,
		IsFirst:     isFirst,
		Status:      RebateStatusPending,
		CreatedAt:   common.GetTimestamp(),
	}
	if err := model.DB.Create(rebate).Error; err != nil {
		// 唯一索引冲突：支付回调重试导致的重复事件，静默跳过
		common.SysLog(fmt.Sprintf("affiliate: 创建返利记录跳过 source=%s/%s err=%s", evt.SourceType, evt.SourceId, err.Error()))
		return
	}
	common.SysLog(fmt.Sprintf("affiliate: 生成返利记录 id=%d inviter=%d invitee=%d quota=%d first=%v", rebate.Id, rebate.InviterId, rebate.InviteeId, rebateQuota, isFirst))

	// 自动审核且无延迟：立即到账；有延迟则由后台任务到期通过
	if s.AuditMode == AuditModeAuto && s.AutoAuditDelayMinutes <= 0 {
		if err := approveRebate(rebate.Id, 0); err != nil {
			common.SysError(fmt.Sprintf("affiliate: 自动审核失败 id=%d err=%s", rebate.Id, err.Error()))
		}
	}
}

// approveRebate 审核通过：返利进入邀请人的邀请账户（aff_quota）
func approveRebate(id int, reviewerId int) error {
	var inviterId, rebateQuota int
	err := model.DB.Transaction(func(tx *gorm.DB) error {
		rebate := &Rebate{}
		if err := lockForUpdate(tx).First(rebate, "id = ?", id).Error; err != nil {
			return errors.New("返利记录不存在")
		}
		if rebate.Status != RebateStatusPending {
			return errors.New("该记录已审核，请勿重复操作")
		}
		now := common.GetTimestamp()
		// 仅正常状态的邀请人可到账；原子更新防止并发问题
		result := tx.Model(&model.User{}).
			Where("id = ? AND status = ?", rebate.InviterId, common.UserStatusEnabled).
			Updates(map[string]interface{}{
				"aff_quota":   gorm.Expr("aff_quota + ?", rebate.RebateQuota),
				"aff_history": gorm.Expr("aff_history + ?", rebate.RebateQuota),
			})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			// 邀请人已注销或被封禁：记录转为拒绝，不发放
			return tx.Model(&Rebate{}).Where("id = ?", rebate.Id).Updates(map[string]interface{}{
				"status":      RebateStatusRejected,
				"reviewed_at": now,
				"reviewer_id": reviewerId,
				"remark":      "邀请人账号不存在或状态异常，自动拒绝",
			}).Error
		}
		if err := tx.Model(&Rebate{}).Where("id = ?", rebate.Id).Updates(map[string]interface{}{
			"status":      RebateStatusApproved,
			"reviewed_at": now,
			"reviewer_id": reviewerId,
		}).Error; err != nil {
			return err
		}
		inviterId = rebate.InviterId
		rebateQuota = rebate.RebateQuota
		return nil
	})
	if err == nil && rebateQuota > 0 {
		model.RecordLog(inviterId, model.LogTypeSystem, common.NewMessage("Affiliate rebate credited: {{quota}} (added to inviter account, transferable to balance)", map[string]any{"quota": logger.LogQuota(rebateQuota)}))
	}
	return err
}

// rejectRebate 审核拒绝：不发放
func rejectRebate(id int, reviewerId int, remark string) error {
	return model.DB.Transaction(func(tx *gorm.DB) error {
		rebate := &Rebate{}
		if err := lockForUpdate(tx).First(rebate, "id = ?", id).Error; err != nil {
			return errors.New("返利记录不存在")
		}
		if rebate.Status != RebateStatusPending {
			return errors.New("该记录已审核，请勿重复操作")
		}
		return tx.Model(&Rebate{}).Where("id = ?", rebate.Id).Updates(map[string]interface{}{
			"status":      RebateStatusRejected,
			"reviewed_at": common.GetTimestamp(),
			"reviewer_id": reviewerId,
			"remark":      remark,
		}).Error
	})
}

// batchReview 批量审核，返回成功条数与最后一个错误
func batchReview(ids []int, reviewerId int, approve bool, remark string) (succeeded int, lastErr error) {
	for _, id := range ids {
		var err error
		if approve {
			err = approveRebate(id, reviewerId)
		} else {
			err = rejectRebate(id, reviewerId, remark)
		}
		if err != nil {
			lastErr = fmt.Errorf("记录 %d: %s", id, err.Error())
			continue
		}
		succeeded++
	}
	return succeeded, lastErr
}

// autoAuditLoop 自动审核后台任务：每分钟扫描到期的待审核记录并自动通过
func autoAuditLoop() {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		s := GetSetting()
		if !s.Enabled || s.AuditMode != AuditModeAuto {
			continue
		}
		deadline := common.GetTimestamp() - int64(s.AutoAuditDelayMinutes)*60
		var ids []int
		if err := model.DB.Model(&Rebate{}).
			Where("status = ? AND created_at <= ?", RebateStatusPending, deadline).
			Order("id asc").Limit(100).
			Pluck("id", &ids).Error; err != nil {
			common.SysError("affiliate: 自动审核扫描失败: " + err.Error())
			continue
		}
		for _, id := range ids {
			if err := approveRebate(id, 0); err != nil {
				common.SysError(fmt.Sprintf("affiliate: 自动审核失败 id=%d err=%s", id, err.Error()))
			}
		}
	}
}
