package affiliate

import (
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// 返利记录状态
const (
	RebateStatusPending  = 1 // 待审核
	RebateStatusApproved = 2 // 已通过（已到账邀请账户）
	RebateStatusRejected = 3 // 已拒绝
)

// Rebate 邀请返利记录
// (source_type, source_id) 唯一索引：防止支付回调重试产生重复返利
type Rebate struct {
	Id          int     `json:"id"`
	InviterId   int     `json:"inviter_id" gorm:"index"`
	InviteeId   int     `json:"invitee_id" gorm:"index"`
	SourceType  string  `json:"source_type" gorm:"type:varchar(20);uniqueIndex:idx_affiliate_rebate_source"` // topup / redemption
	SourceId    string  `json:"source_id" gorm:"type:varchar(191);uniqueIndex:idx_affiliate_rebate_source"`  // 订单号或兑换码ID
	BaseQuota   int     `json:"base_quota"`                                                                  // 被邀请人本次到账额度（返利基数）
	Ratio       float64 `json:"ratio"`                                                                       // 本次使用的比例快照(%)
	RebateQuota int     `json:"rebate_quota"`                                                                // 返利额度
	IsFirst     bool    `json:"is_first"`                                                                    // 是否首充返利
	Status      int     `json:"status" gorm:"index;default:1"`
	CreatedAt   int64   `json:"created_at" gorm:"index"`
	ReviewedAt  int64   `json:"reviewed_at"`
	ReviewerId  int     `json:"reviewer_id"` // 审核人，自动审核为 0
	Remark      string  `json:"remark" gorm:"type:varchar(255)"`
}

func (Rebate) TableName() string {
	return "affiliate_rebates"
}

// Migrate 建表/迁移，由 main.go 在数据库初始化后调用一次
func Migrate() error {
	return model.DB.AutoMigrate(&Rebate{})
}

// lockForUpdate 行级锁（SQLite 不支持 FOR UPDATE，与主项目 model 包同策略）
func lockForUpdate(tx *gorm.DB) *gorm.DB {
	if common.UsingMainDatabase(common.DatabaseTypeSQLite) {
		return tx
	}
	return tx.Clauses(clause.Locking{Strength: "UPDATE"})
}

// hasNonRejectedRebate 被邀请人是否已存在非拒绝的返利记录（用于首充判定）
func hasNonRejectedRebate(inviteeId int) (bool, error) {
	var count int64
	err := model.DB.Model(&Rebate{}).
		Where("invitee_id = ? AND status <> ?", inviteeId, RebateStatusRejected).
		Count(&count).Error
	return count > 0, err
}

// sumRebateQuota 统计某邀请人指定状态的返利额度合计
func sumRebateQuota(inviterId int, status int) (int64, error) {
	var total int64
	err := model.DB.Model(&Rebate{}).
		Where("inviter_id = ? AND status = ?", inviterId, status).
		Select("COALESCE(SUM(rebate_quota), 0)").
		Scan(&total).Error
	return total, err
}

// countInvitees 统计邀请人数
func countInvitees(inviterId int) (int64, error) {
	var count int64
	err := model.DB.Model(&model.User{}).
		Where("inviter_id = ?", inviterId).
		Count(&count).Error
	return count, err
}

// listRebates 分页查询返利记录；inviterId/status 为 0 表示不筛选
func listRebates(inviterId int, status int, startIdx int, pageSize int) ([]*Rebate, int64, error) {
	query := model.DB.Model(&Rebate{})
	if inviterId != 0 {
		query = query.Where("inviter_id = ?", inviterId)
	}
	if status != 0 {
		query = query.Where("status = ?", status)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var rebates []*Rebate
	err := query.Order("id desc").Limit(pageSize).Offset(startIdx).Find(&rebates).Error
	return rebates, total, err
}

// listInvitees 分页查询被邀请用户；inviterId 为 0 表示查询全部邀请关系（管理端），
// keyword 非空时按 被邀请人用户名 或 邀请人用户名 模糊匹配
func listInvitees(inviterId int, keyword string, startIdx int, pageSize int) ([]*model.User, int64, error) {
	query := model.DB.Model(&model.User{}).Select("id, username, inviter_id, created_at")
	if inviterId != 0 {
		query = query.Where("inviter_id = ?", inviterId)
	} else {
		query = query.Where("inviter_id <> 0")
	}
	if keyword != "" {
		var inviterIds []int
		if err := model.DB.Model(&model.User{}).
			Where("username LIKE ?", "%"+keyword+"%").
			Pluck("id", &inviterIds).Error; err != nil {
			return nil, 0, err
		}
		if len(inviterIds) > 0 {
			query = query.Where("username LIKE ? OR inviter_id IN ?", "%"+keyword+"%", inviterIds)
		} else {
			query = query.Where("username LIKE ?", "%"+keyword+"%")
		}
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var users []*model.User
	err := query.Order("id desc").Limit(pageSize).Offset(startIdx).Find(&users).Error
	return users, total, err
}

// getUsernameMap 批量查询用户名（含已注销用户）
func getUsernameMap(userIds []int) (map[int]string, error) {
	result := make(map[int]string)
	if len(userIds) == 0 {
		return result, nil
	}
	var users []*model.User
	if err := model.DB.Unscoped().Model(&model.User{}).
		Select("id, username").
		Where("id IN ?", userIds).
		Find(&users).Error; err != nil {
		return nil, err
	}
	for _, u := range users {
		result[u.Id] = u.Username
	}
	return result, nil
}

// getChargedUserIdSet 查询给定用户中"发生过充值/兑换到账"的用户集合（用于首充状态展示）
func getChargedUserIdSet(userIds []int) (map[int]bool, error) {
	result := make(map[int]bool)
	if len(userIds) == 0 {
		return result, nil
	}
	// 有返利记录（任意状态）即代表发生过到账
	var ids []int
	if err := model.DB.Model(&Rebate{}).
		Where("invitee_id IN ?", userIds).
		Distinct("invitee_id").
		Pluck("invitee_id", &ids).Error; err != nil {
		return nil, err
	}
	for _, id := range ids {
		result[id] = true
	}
	// 在线充值成功记录（覆盖模块启用前 / 比例为 0 时的到账）
	ids = ids[:0]
	if err := model.DB.Model(&model.TopUp{}).
		Where("user_id IN ? AND status = ?", userIds, common.TopUpStatusSuccess).
		Distinct("user_id").
		Pluck("user_id", &ids).Error; err != nil {
		return nil, err
	}
	for _, id := range ids {
		result[id] = true
	}
	// CDK 兑换记录
	ids = ids[:0]
	if err := model.DB.Model(&model.Redemption{}).
		Where("used_user_id IN ? AND status = ?", userIds, common.RedemptionCodeStatusUsed).
		Distinct("used_user_id").
		Pluck("used_user_id", &ids).Error; err != nil {
		return nil, err
	}
	for _, id := range ids {
		result[id] = true
	}
	return result, nil
}

// getApprovedRebateMap 批量统计各被邀请人已产生的到账返利合计
func getApprovedRebateMap(inviteeIds []int) (map[int]int, error) {
	result := make(map[int]int)
	if len(inviteeIds) == 0 {
		return result, nil
	}
	type row struct {
		InviteeId int
		Total     int
	}
	var rows []row
	if err := model.DB.Model(&Rebate{}).
		Select("invitee_id, COALESCE(SUM(rebate_quota), 0) as total").
		Where("invitee_id IN ? AND status = ?", inviteeIds, RebateStatusApproved).
		Group("invitee_id").
		Scan(&rows).Error; err != nil {
		return nil, err
	}
	for _, r := range rows {
		result[r.InviteeId] = r.Total
	}
	return result, nil
}

// getConsumptionMap 统计每个用户的累计消费（logs type=2 的 quota 合计）
func getConsumptionMap(userIds []int) (map[int]int64, error) {
	result := make(map[int]int64)
	if len(userIds) == 0 {
		return result, nil
	}
	type row struct {
		UserId int
		Total  int64
	}
	var rows []row
	if err := model.DB.Table("logs").
		Select("user_id, COALESCE(SUM(quota), 0) as total").
		Where("user_id IN ? AND type = ?", userIds, model.LogTypeConsume).
		Group("user_id").
		Scan(&rows).Error; err != nil {
		return nil, err
	}
	for _, r := range rows {
		result[r.UserId] = r.Total
	}
	return result, nil
}

// TopupStats 用户充值统计
type TopupStats struct {
	Total      int64 // 累计充值额度
	Count      int64 // 累计充值笔数
	MonthTotal int64 // 本月充值额度
}

// getTopupStatsMap 统计每个用户的充值情况（仅成功记录）
func getTopupStatsMap(userIds []int) (map[int]*TopupStats, error) {
	result := make(map[int]*TopupStats)
	if len(userIds) == 0 {
		return result, nil
	}
	now := time.Now()
	monthStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location()).Unix()
	type row struct {
		UserId     int
		Total      int64
		Count      int64
		MonthTotal int64
	}
	var rows []row
	if err := model.DB.Model(&model.TopUp{}).
		Select("user_id, COALESCE(SUM(amount), 0) as total, COUNT(*) as count, "+
			"COALESCE(SUM(CASE WHEN create_time >= ? THEN amount ELSE 0 END), 0) as month_total", monthStart).
		Where("user_id IN ? AND status = ?", userIds, common.TopUpStatusSuccess).
		Group("user_id").
		Scan(&rows).Error; err != nil {
		return nil, err
	}
	for _, r := range rows {
		result[r.UserId] = &TopupStats{Total: r.Total, Count: r.Count, MonthTotal: r.MonthTotal}
	}
	return result, nil
}
