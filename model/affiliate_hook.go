package model

import (
	"fmt"

	"github.com/QuantumNous/new-api/common"

	"github.com/bytedance/gopkg/util/gopool"
)

// 本文件为"到账成功事件"钩子的最小定义，供外部模块（如 affiliate 邀请返利模块）
// 订阅充值/兑换到账事件，model 包不依赖任何订阅方的业务逻辑。

// 到账来源类型
const (
	TopupSourceTypeTopup      = "topup"      // 在线充值 / 管理员补单
	TopupSourceTypeRedemption = "redemption" // CDK 兑换码
)

// TopupSuccessEvent 到账成功事件
type TopupSuccessEvent struct {
	UserId     int    // 到账用户
	QuotaAdded int    // 实际到账额度
	SourceType string // TopupSourceTypeTopup / TopupSourceTypeRedemption
	SourceId   string // 订单号 trade_no 或兑换码唯一标识
}

var topupSuccessHooks []func(TopupSuccessEvent)

// RegisterTopupSuccessHook 注册到账成功回调（应在服务启动阶段调用，非并发安全）
func RegisterTopupSuccessHook(hook func(TopupSuccessEvent)) {
	topupSuccessHooks = append(topupSuccessHooks, hook)
}

// EmitTopupSuccess 异步派发到账成功事件，任何回调异常都不影响主流程
func EmitTopupSuccess(evt TopupSuccessEvent) {
	for _, hook := range topupSuccessHooks {
		h := hook
		gopool.Go(func() {
			defer func() {
				if r := recover(); r != nil {
					common.SysError(fmt.Sprintf("topup success hook panic: %v", r))
				}
			}()
			h(evt)
		})
	}
}
