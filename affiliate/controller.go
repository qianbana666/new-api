package affiliate

import (
	"errors"
	"strconv"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"

	"github.com/gin-gonic/gin"
)

// maskUsername 用户名脱敏：前2位 + *** + 后4位（用户名较短时动态收缩）
func maskUsername(username string) string {
	runes := []rune(username)
	n := len(runes)
	if n <= 4 {
		// 太短，只露第1位
		return string(runes[:1]) + "***"
	}
	if n <= 6 {
		// 不足以同时露前2后4，只露前2
		return string(runes[:2]) + "***"
	}
	return string(runes[:2]) + "***" + string(runes[n-4:])
}

// SummaryResponse 用户端推广概览
type SummaryResponse struct {
	Enabled               bool    `json:"enabled"`
	FirstRebateRatio      float64 `json:"first_rebate_ratio"`
	RepeatRebateRatio     float64 `json:"repeat_rebate_ratio"`
	AuditMode             string  `json:"audit_mode"`
	AutoAuditDelayMinutes int     `json:"auto_audit_delay_minutes"` // 自动审核延迟（分钟），用于前端展示解锁时间
	PendingQuota          int64   `json:"pending_quota"`            // 待确认（待审核合计）
	TotalQuota            int64   `json:"total_quota"`              // 总收入（已到账合计）
	InviteeCount          int64   `json:"invitee_count"`            // 邀请人数
	AffQuota              int     `json:"aff_quota"`                // 当前邀请账户余额（可划转）
	AffCode           string  `json:"aff_code"`      // 邀请码
}

// GetSummary 用户端：推广概览统计
func GetSummary(c *gin.Context) {
	userId := c.GetInt("id")
	user, err := model.GetUserById(userId, true)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	s := GetSetting()
	resp := SummaryResponse{
		Enabled:               s.Enabled,
		FirstRebateRatio:      normalizeRatio(s.FirstRebateRatio),
		RepeatRebateRatio:     normalizeRatio(s.RepeatRebateRatio),
		AuditMode:             s.AuditMode,
		AutoAuditDelayMinutes: s.AutoAuditDelayMinutes,
		AffQuota:              user.AffQuota,
		AffCode:               user.AffCode,
	}
	if resp.PendingQuota, err = sumRebateQuota(userId, RebateStatusPending); err != nil {
		common.ApiError(c, err)
		return
	}
	if resp.TotalQuota, err = sumRebateQuota(userId, RebateStatusApproved); err != nil {
		common.ApiError(c, err)
		return
	}
	if resp.InviteeCount, err = countInvitees(userId); err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, resp)
}

// InviteeItem 被邀请用户条目
type InviteeItem struct {
	UserId           int    `json:"user_id"`
	Username         string `json:"username"`
	InviterId        int    `json:"inviter_id,omitempty"`
	InviterUsername  string `json:"inviter_username,omitempty"`
	RegisteredAt     int64  `json:"registered_at"`
	FirstCharged     bool   `json:"first_charged"`      // 是否已首充（充值或兑换过）
	TotalRebate      int    `json:"total_rebate"`       // 为邀请人产生的到账返利合计
	TotalConsumption int64  `json:"total_consumption"`  // 该好友累计消费额度
	TotalTopup       int64  `json:"total_topup"`        // 该好友累计充值额度
	TopupCount       int64  `json:"topup_count"`        // 该好友累计充值笔数
	MonthTopup       int64  `json:"month_topup"`        // 该好友本月充值额度
}

// buildInviteeItems 组装被邀请用户列表；mask 控制用户名是否脱敏
func buildInviteeItems(users []*model.User, mask bool, withInviter bool) ([]*InviteeItem, error) {
	inviteeIds := make([]int, 0, len(users))
	inviterIds := make([]int, 0, len(users))
	for _, u := range users {
		inviteeIds = append(inviteeIds, u.Id)
		inviterIds = append(inviterIds, u.InviterId)
	}
	chargedSet, err := getChargedUserIdSet(inviteeIds)
	if err != nil {
		return nil, err
	}
	rebateMap, err := getApprovedRebateMap(inviteeIds)
	if err != nil {
		return nil, err
	}
	consumptionMap, err := getConsumptionMap(inviteeIds)
	if err != nil {
		return nil, err
	}
	topupMap, err := getTopupStatsMap(inviteeIds)
	if err != nil {
		return nil, err
	}
	var inviterNames map[int]string
	if withInviter {
		if inviterNames, err = getUsernameMap(inviterIds); err != nil {
			return nil, err
		}
	}
	items := make([]*InviteeItem, 0, len(users))
	for _, u := range users {
		item := &InviteeItem{
			UserId:           u.Id,
			Username:         u.Username,
			RegisteredAt:     u.CreatedAt,
			FirstCharged:     chargedSet[u.Id],
			TotalRebate:      rebateMap[u.Id],
			TotalConsumption: consumptionMap[u.Id],
		}
		if stats := topupMap[u.Id]; stats != nil {
			item.TotalTopup = stats.Total
			item.TopupCount = stats.Count
			item.MonthTopup = stats.MonthTotal
		}
		if mask {
			item.Username = maskUsername(u.Username)
			item.UserId = 0 // 用户端不暴露真实 user id
		}
		if withInviter {
			item.InviterId = u.InviterId
			item.InviterUsername = inviterNames[u.InviterId]
		}
		items = append(items, item)
	}
	return items, nil
}

// GetInvitees 用户端：我邀请的用户列表（脱敏）
func GetInvitees(c *gin.Context) {
	userId := c.GetInt("id")
	pageInfo := common.GetPageQuery(c)
	users, total, err := listInvitees(userId, "", pageInfo.GetStartIdx(), pageInfo.GetPageSize())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	items, err := buildInviteeItems(users, true, false)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	pageInfo.SetTotal(int(total))
	pageInfo.SetItems(items)
	common.ApiSuccess(c, pageInfo)
}

// RebateItem 返利记录条目（含用户名）
type RebateItem struct {
	*Rebate
	InviterUsername string `json:"inviter_username,omitempty"`
	InviteeUsername string `json:"invitee_username"`
}

// buildRebateItems 组装返利记录列表；mask 控制被邀请人用户名是否脱敏
func buildRebateItems(rebates []*Rebate, mask bool, withInviter bool) ([]*RebateItem, error) {
	userIds := make([]int, 0, len(rebates)*2)
	for _, r := range rebates {
		userIds = append(userIds, r.InviteeId)
		if withInviter {
			userIds = append(userIds, r.InviterId)
		}
	}
	nameMap, err := getUsernameMap(userIds)
	if err != nil {
		return nil, err
	}
	items := make([]*RebateItem, 0, len(rebates))
	for _, r := range rebates {
		item := &RebateItem{Rebate: r, InviteeUsername: nameMap[r.InviteeId]}
		if mask {
			item.InviteeUsername = maskUsername(item.InviteeUsername)
			// 用户端不暴露被邀请人真实 id 与订单号
			masked := *r
			masked.InviteeId = 0
			masked.SourceId = ""
			item.Rebate = &masked
		}
		if withInviter {
			item.InviterUsername = nameMap[r.InviterId]
		}
		items = append(items, item)
	}
	return items, nil
}

// GetRebates 用户端：我的返利明细（脱敏）
func GetRebates(c *gin.Context) {
	userId := c.GetInt("id")
	pageInfo := common.GetPageQuery(c)
	rebates, total, err := listRebates(userId, 0, pageInfo.GetStartIdx(), pageInfo.GetPageSize())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	items, err := buildRebateItems(rebates, true, false)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	pageInfo.SetTotal(int(total))
	pageInfo.SetItems(items)
	common.ApiSuccess(c, pageInfo)
}

// AdminGetRebates 管理端：返利记录查询（可按状态/邀请人筛选）
func AdminGetRebates(c *gin.Context) {
	pageInfo := common.GetPageQuery(c)
	status, _ := strconv.Atoi(c.Query("status"))
	inviterId, _ := strconv.Atoi(c.Query("user_id"))
	rebates, total, err := listRebates(inviterId, status, pageInfo.GetStartIdx(), pageInfo.GetPageSize())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	items, err := buildRebateItems(rebates, false, true)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	pageInfo.SetTotal(int(total))
	pageInfo.SetItems(items)
	common.ApiSuccess(c, pageInfo)
}

// ReviewRequest 审核请求
type ReviewRequest struct {
	Ids    []int  `json:"ids" binding:"required"`
	Remark string `json:"remark"`
}

// ReviewResponse 审核结果
type ReviewResponse struct {
	Succeeded int    `json:"succeeded"`
	Failed    int    `json:"failed"`
	Error     string `json:"error,omitempty"`
}

func adminReview(c *gin.Context, approve bool) {
	req := ReviewRequest{}
	if err := c.ShouldBindJSON(&req); err != nil {
		common.ApiError(c, err)
		return
	}
	if len(req.Ids) == 0 {
		common.ApiError(c, errors.New("未选择任何记录"))
		return
	}
	reviewerId := c.GetInt("id")
	succeeded, lastErr := batchReview(req.Ids, reviewerId, approve, req.Remark)
	resp := ReviewResponse{Succeeded: succeeded, Failed: len(req.Ids) - succeeded}
	if lastErr != nil {
		resp.Error = lastErr.Error()
	}
	common.ApiSuccess(c, resp)
}

// AdminApproveRebates 管理端：批量审核通过
func AdminApproveRebates(c *gin.Context) {
	adminReview(c, true)
}

// AdminRejectRebates 管理端：批量审核拒绝
func AdminRejectRebates(c *gin.Context) {
	adminReview(c, false)
}

// AdminGetInvitations 管理端：邀请关系记录（谁邀请了谁，不脱敏）
func AdminGetInvitations(c *gin.Context) {
	pageInfo := common.GetPageQuery(c)
	keyword := c.Query("keyword")
	users, total, err := listInvitees(0, keyword, pageInfo.GetStartIdx(), pageInfo.GetPageSize())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	items, err := buildInviteeItems(users, false, true)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	pageInfo.SetTotal(int(total))
	pageInfo.SetItems(items)
	common.ApiSuccess(c, pageInfo)
}
