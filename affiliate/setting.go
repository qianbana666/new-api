package affiliate

import (
	"github.com/QuantumNous/new-api/setting/config"
)

// 审核模式
const (
	AuditModeManual = "manual" // 人工审核
	AuditModeAuto   = "auto"   // 自动审核
)

// Setting 邀请返利配置（配置组：affiliate_setting，前端以 affiliate_setting.xxx 读写）
type Setting struct {
	Enabled               bool    `json:"enabled"`                  // 总开关
	FirstRebateRatio      float64 `json:"first_rebate_ratio"`       // 首充返利比例(%)，设 10 表示被邀请人到账 100 返 10
	RepeatRebateRatio     float64 `json:"repeat_rebate_ratio"`      // 后续每次返利比例(%)，0 表示后续不返
	RebateOnRedemption    bool    `json:"rebate_on_redemption"`     // CDK 兑换是否参与返利
	AuditMode             string  `json:"audit_mode"`               // manual 人工审核 / auto 自动审核
	AutoAuditDelayMinutes int     `json:"auto_audit_delay_minutes"` // 自动审核延迟（分钟），0=立即到账
}

var affiliateSetting = Setting{
	Enabled:               false,
	FirstRebateRatio:      0,
	RepeatRebateRatio:     0,
	RebateOnRedemption:    true,
	AuditMode:             AuditModeManual,
	AutoAuditDelayMinutes: 0,
}

func init() {
	// 注册到全局配置管理器，自动获得 option 存取与热更新能力
	config.GlobalConfig.Register("affiliate_setting", &affiliateSetting)
}

// GetSetting 获取邀请返利配置
func GetSetting() *Setting {
	return &affiliateSetting
}

// normalizeRatio 比例合法化：限制在 0 ~ 100
func normalizeRatio(ratio float64) float64 {
	if ratio < 0 {
		return 0
	}
	if ratio > 100 {
		return 100
	}
	return ratio
}
