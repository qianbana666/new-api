# 邀请返利模块（Affiliate Rebate）设计文档

> 版本：v1.0（设计稿，待确认后实施）
> 目标项目：new-api v1.0.0-rc.22
> 设计原则：**独立模块、最小侵入、可单独开源**

---

## 1. 需求概述

| 编号 | 需求 | 说明 |
|------|------|------|
| R1 | 管理端可配置返利比例 | "首充返利比例"与"后续每次返利比例"**分开配置**，均可自定义 |
| R2 | 触发场景 | 被邀请用户 **在线充值**（易支付/Stripe/Creem/Waffo/Waffo Pancake/管理员补单）或 **兑换 CDK** 成功后触发 |
| R3 | 只给邀请人 | 返利仅发给邀请人（inviter），被邀请人不获得任何额外奖励 |
| R4 | 审核机制 | 返利先生成"待审核"记录；支持 **自动审核**（可设置审核延迟时间，到时自动到账，延迟为 0 则立即到账）和 **人工审核**（管理员通过后到账）两种模式，管理端可切换 |
| R5 | 返利去向 | 审核通过后返利进入邀请人的 **邀请账户（AffQuota）**，用户再通过现有"划转到余额"功能转入可用额度 |
| R6 | 个人中心新增"推广计划"选项卡 | 展示：邀请链接、统计（待确认 / 总收入 / 邀请人数）、被邀请用户列表（已注册暂未首充 / 已首充）、返利明细记录 |
| R7 | 管理端新增"推广管理"页面 | 返利审核（待审核列表、通过/拒绝含批量、全部记录查询）+ **邀请关系记录**（谁邀请了谁、注册时间、是否已首充、累计产生返利） |
| R8 | 模块化 | 新代码集中在独立目录，原项目文件仅做单行挂钩，便于开源与升级合并 |

---

## 2. 总体架构

```
┌─────────────────────────────────────────────────────────────┐
│                        原项目（最小侵入）                      │
│                                                             │
│  充值成功点 ×6 / CDK兑换成功点 ×1                              │
│      │  仅插入一行:  model.EmitTopupSuccess(evt)              │
│      ▼                                                      │
│  model/affiliate_hook.go (新增, 仅定义钩子, 不含业务)           │
└──────────────┬──────────────────────────────────────────────┘
               │ 事件回调（init 时注册，单向依赖 affiliate → model）
               ▼
┌─────────────────────────────────────────────────────────────┐
│              affiliate/  独立模块（可单独开源）                 │
│                                                             │
│  setting.go    配置组 affiliate_setting（复用 GlobalConfig）  │
│  model.go      AffiliateRebate 返利记录表 + 自迁移             │
│  service.go    首充判定 / 比例计算 / 发放 / 审核               │
│  controller.go 用户端 + 管理端 HTTP 接口                      │
│  router.go     RegisterRoutes() 一次性注册全部路由             │
│  README.md     模块说明（开源用）                              │
└─────────────────────────────────────────────────────────────┘
```

**解耦手段：**

1. **事件钩子**：`model` 包内新增极小的钩子文件（只有变量定义与触发函数，无业务逻辑）。`affiliate` 包在 `init()` 中注册回调，避免 `model → affiliate` 的反向依赖和 import cycle。
2. **配置零侵入**：使用项目已有的 `config.GlobalConfig.Register("affiliate_setting", ...)` 机制（同 `checkin_setting`），**无需修改** `model/option.go`；前端以 `affiliate_setting.xxx` 为 option key 通过现有 `/api/option` 读写。
3. **建表自治**：`affiliate.Migrate()` 由 `main.go` 一行调用，**不修改** `model/main.go` 的迁移列表。
4. **路由自治**：`affiliate.RegisterRoutes(apiRouter)` 由 `router/api-router.go` 一行调用。

---

## 3. 后端设计

### 3.1 目录结构（新增）

```
affiliate/
├── README.md        # 模块说明、集成点清单（开源发布用）
├── setting.go       # 配置结构体 + GlobalConfig 注册 + 访问器
├── model.go         # AffiliateRebate 表定义 + Migrate() + 数据访问
├── service.go       # 核心业务：事件处理、首充判定、发放、审核
├── controller.go    # HTTP handlers（用户端 + 管理端）
└── router.go        # RegisterRoutes(group *gin.RouterGroup)
```

### 3.2 配置项（affiliate_setting 配置组）

```go
type AffiliateSetting struct {
    Enabled            bool    `json:"enabled"`              // 总开关，默认 false
    FirstRebateRatio   float64 `json:"first_rebate_ratio"`   // 首充返利比例(%)，如 20 表示 20%
    RepeatRebateRatio  float64 `json:"repeat_rebate_ratio"`  // 后续每次返利比例(%)，0 表示后续不返
    RebateOnRedemption bool    `json:"rebate_on_redemption"` // CDK 兑换是否参与返利，默认 true
    AuditMode          string  `json:"audit_mode"`           // "manual"人工审核 / "auto"自动审核
    AutoAuditDelayMinutes int  `json:"auto_audit_delay_minutes"` // 自动审核延迟（分钟），0=立即到账；>0 则返利先"冷却"，到时后台任务自动通过
}
```

- 前端 option key：`affiliate_setting.enabled`、`affiliate_setting.first_rebate_ratio` 等。
- **比例语义（百分比）**：设置 10 表示 10%，被邀请人到账 100 则邀请人返 10。合法范围 0 ~ 100，非法值拒绝保存。
- 与现有邀请注册奖励（QuotaForInviter）互不影响，可叠加使用。
- 遵循现有支付合规开关：`operation_setting.IsPaymentComplianceConfirmed()` 为 false 时不产生返利（与现有注册邀请奖励行为一致）。

### 3.3 数据表：affiliate_rebates

```go
type AffiliateRebate struct {
    Id          int    `json:"id"`
    InviterId   int    `json:"inviter_id" gorm:"index"`        // 邀请人
    InviteeId   int    `json:"invitee_id" gorm:"index"`        // 被邀请人（充值者）
    SourceType  string `json:"source_type" gorm:"type:varchar(20);index"` // topup / redemption
    SourceId    string `json:"source_id" gorm:"type:varchar(255);index"`  // 订单号 trade_no 或 兑换码ID
    BaseQuota   int    `json:"base_quota"`                     // 被邀请人本次到账额度（返利基数）
    Ratio       float64 `json:"ratio"`                         // 本次使用的比例快照(%)
    RebateQuota int    `json:"rebate_quota"`                   // 返利额度 = BaseQuota * Ratio / 100
    IsFirst     bool   `json:"is_first"`                       // 是否首充返利
    Status      int    `json:"status" gorm:"index"`            // 1待审核 2已通过 3已拒绝
    CreatedAt   int64  `json:"created_at"`
    ReviewedAt  int64  `json:"reviewed_at"`
    ReviewerId  int    `json:"reviewer_id"`                    // 审核人（自动审核为 0）
    Remark      string `json:"remark" gorm:"type:varchar(255)"` // 拒绝原因等
}
```

**唯一性保障**：`(source_type, source_id)` 建唯一索引，天然防止 webhook 重试产生重复返利记录。

### 3.4 事件钩子（原项目唯一的逻辑接入点）

新增 `model/affiliate_hook.go`（放在 model 包内，约 30 行，无业务逻辑）：

```go
// TopupSuccessEvent 到账成功事件（在线充值 / CDK 兑换）
type TopupSuccessEvent struct {
    UserId     int    // 到账用户
    QuotaAdded int    // 实际到账额度
    SourceType string // "topup" / "redemption"
    SourceId   string // trade_no 或 兑换码ID
}

var topupSuccessHooks []func(TopupSuccessEvent)

func RegisterTopupSuccessHook(h func(TopupSuccessEvent)) { ... }
func EmitTopupSuccess(evt TopupSuccessEvent)             { // 异步 gopool 派发，panic 恢复，绝不影响主流程 }
```

**挂钩位置（每处仅一行调用，且都在"pending → success 状态翻转成功"之后，天然幂等）：**

| # | 文件 | 函数 | 位置 |
|---|------|------|------|
| 1 | controller/topup.go | `EpayNotify` | `RecordTopupLog` 之后（约 L407） |
| 2 | model/topup.go | `Recharge`（Stripe） | 事务成功后（约 L157） |
| 3 | model/topup.go | `RechargeCreem` | 事务成功后（约 L462） |
| 4 | model/topup.go | `RechargeWaffo` | `quotaToAdd > 0` 分支内（约 L524） |
| 5 | model/topup.go | `RechargeWaffoPancake` | `quotaToAdd > 0` 分支内（约 L585） |
| 6 | model/topup.go | `ManualCompleteTopUp` | 事务成功后（约 L389） |
| 7 | model/redemption.go | `Redeem` | `RecordLog` 之后（约 L184），SourceType=redemption |

> 注：Waffo/Pancake 的幂等分支（已成功直接 return）不会走到挂钩行，无重复触发风险；再叠加 3.3 的唯一索引双保险。

### 3.5 核心业务流程（affiliate/service.go）

```
HandleTopupSuccess(evt):
  1. 开关检查: Enabled? 合规确认? QuotaAdded > 0?
  2. 若 SourceType == redemption 且 !RebateOnRedemption → 跳过
  3. 查被邀请人 InviterId（model.GetUserById，走缓存）；无邀请人 → 跳过
  4. 首充判定: affiliate_rebates 中不存在 invitee_id = X 且 status != 拒绝 的记录 → 首充
  5. 取比例: 首充用 FirstRebateRatio，否则 RepeatRebateRatio；比例 <= 0 → 跳过
  6. RebateQuota = floor(QuotaAdded * Ratio / 100)；<= 0 → 跳过
  7. 创建返利记录（status = 待审核），唯一索引冲突 → 静默跳过（幂等）
  8. 若 AuditMode == auto 且 AutoAuditDelayMinutes == 0 → 立即 approve(记录, reviewerId=0)
     若 AuditMode == auto 且延迟 > 0 → 保持待审核（冷却中），由后台任务到期自动通过
```

```
后台自动审核任务 autoAuditLoop():   # affiliate.Init() 启动，goroutine 每分钟扫描一次
  条件: AuditMode == auto 且 Enabled
  扫描: status = 待审核 且 created_at + AutoAuditDelayMinutes*60 <= now 的记录
  逐条 approve(记录, reviewerId=0)，失败仅记日志下轮重试
  说明: 切换回 manual 模式后任务不再自动通过，存量待审核转人工处理
```

```
approve(rebate, reviewerId):   # 事务内执行
  1. 行锁加载记录, 校验 status == 待审核（防重复审核）
  2. status → 已通过, 记录 reviewed_at / reviewer_id
  3. 邀请人 aff_quota += RebateQuota, aff_history += RebateQuota（SQL 表达式原子更新）
  4. 事务外 RecordLog(inviterId, LogTypeSystem, "邀请返利到账 ...")

reject(rebate, reviewerId, remark):
  1. 行锁校验 status == 待审核
  2. status → 已拒绝, 记录 remark / reviewed_at / reviewer_id（不发放）
```

**首充定义说明**：以"返利记录是否存在"判定首充，即**模块启用后**的第一笔充值/兑换视为首充。启用前的历史充值不追溯（避免扫描历史订单的复杂度与争议）。

**返利基数说明**：按被邀请人**实际到账额度**（quotaToAdd / redemption.Quota）计算，自动兼容各支付渠道不同的金额换算逻辑。

### 3.6 API 设计

**用户端（UserAuth，前缀 /api/affiliate）：**

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/affiliate/summary` | 统计：待确认额度、累计到账额度、邀请人数、aff_code、功能开关状态、当前比例 |
| GET | `/api/affiliate/invitees?p=&page_size=` | 被邀请用户列表：脱敏用户名、注册时间、状态（暂未首充/已首充）、累计为我产生的返利 |
| GET | `/api/affiliate/rebates?p=&page_size=` | 我的返利明细：时间、来源（充值/CDK）、基数、比例、返利额度、状态 |

**管理端（AdminAuth，前缀 /api/affiliate/admin）：**

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/affiliate/admin/rebates?p=&status=&user_id=` | 返利记录分页查询（按状态/邀请人筛选） |
| POST | `/api/affiliate/admin/rebates/approve` | 批量通过 `{ids: []}`（单个即传一个 id） |
| POST | `/api/affiliate/admin/rebates/reject` | 批量拒绝 `{ids: [], remark: ""}` |
| GET | `/api/affiliate/admin/invitations?p=&keyword=` | 邀请关系记录：邀请人/被邀请人完整用户名、注册时间、首充状态、累计产生返利，支持按用户名搜索 |

**配置读写**：复用现有 `/api/option`（RootAuth），key 为 `affiliate_setting.*`，无需新接口。

**隐私处理**：用户端被邀请人用户名脱敏显示（如 `ab***23`）；管理端显示完整信息。

### 3.7 原项目改动清单（后端，全部为"一行式"或独立新文件）

| 文件 | 改动 | 性质 |
|------|------|------|
| `model/affiliate_hook.go` | **新文件**：事件定义 + 注册/派发函数 | 新增 |
| `controller/topup.go` | EpayNotify 内 +1 行 EmitTopupSuccess | 单行 |
| `model/topup.go` | 5 个充值函数各 +1 行 | 单行×5 |
| `model/redemption.go` | Redeem 内 +1 行 | 单行 |
| `main.go` | +2 行：`_ "affiliate"` 匿名导入（触发配置注册）与 `affiliate.Migrate()` | 单行×2 |
| `router/api-router.go` | +1 行：`affiliate.RegisterRoutes(apiRouter)` | 单行 |
| `model/user.go` | `generateDefaultSidebarConfigForRole` 的 personal 区块 +1 行 `"promotion": true` | 单行 |

---

## 4. 前端设计（web/src，React + TanStack Router + rsbuild）

### 4.1 目录结构（新增）

```
web/src/features/promotion/                 # 用户端"推广计划"（独立模块）
├── api.ts                                  # summary / invitees / rebates 三个接口封装
├── types.ts
├── index.tsx                               # 页面主体
└── components/
    ├── stats-cards.tsx                     # 待确认 / 总收入 / 邀请人数 / 邀请链接复制
    ├── invitee-table.tsx                   # 被邀请用户列表（状态徽标：暂未首充/已首充）
    └── rebate-table.tsx                    # 返利明细（状态徽标：待审核/已到账/已拒绝）

web/src/features/affiliate-admin/           # 管理端"返利审核"（独立模块）
├── api.ts
├── types.ts
├── index.tsx                               # 列表 + 状态筛选 + 批量通过/拒绝
└── components/...

web/src/features/system-settings/general/
└── affiliate-settings-section.tsx          # 新文件：返利配置表单（独立 section 组件）

web/src/routes/_authenticated/promotion/route.tsx        # 新路由（用户端）
web/src/routes/_authenticated/affiliate-admin/route.tsx  # 新路由（管理端）
```

### 4.2 页面设计

**① 个人中心 →「推广计划」页（侧边栏"个人中心"区块新菜单项）**

参考您提供的截图风格：

```
┌────────────────────────────────────────────────────────┐
│ 推广计划                                                │
│ 好友通过您的邀请链接注册后，其充值/兑换将按比例为您返利      │
│                                                        │
│  [待确认]      [总收入]      [邀请人数]                  │
│   $x.xx        $x.xx           N                       │
│                                                        │
│  邀请链接: https://xxx/register?aff=XXXX      [复制]     │
│  （返利到账后进入"邀请账户"，可在钱包页划转到余额）          │
├────────────────────────────────────────────────────────┤
│  Tab: [邀请记录]  [返利明细]                              │
│  邀请记录: 用户 | 注册时间 | 状态(暂未首充/已首充) | 贡献返利 │
│  返利明细: 时间 | 来源 | 类型(首充/复充) | 比例 | 金额 | 状态│
└────────────────────────────────────────────────────────┘
```

- 划转入口不重复造轮子：链接跳转到现有钱包页的"划转到余额"（`/api/user/aff_transfer` 已有完整实现）。
- 功能未启用（`enabled=false`）时页面显示"推广计划暂未开放"。

**② 系统设置 → 计费设置 → 新增「推广返利」section**

表单字段：启用开关、首充返利比例(%)、后续返利比例(%)、CDK 兑换参与返利开关、审核模式（自动/人工）单选。集成方式：在 `billing/section-registry.tsx` 的 `BILLING_SECTIONS` 数组追加一个条目 + `billing/index.tsx` 默认值追加 5 个 key + `types.ts` 补类型（均为数组/对象追加，不改动既有逻辑）。

**③ 管理端 →「推广管理」页（侧边栏"管理员"区块新菜单项，含两个 Tab）**

- Tab1 返利审核：ID | 邀请人 | 被邀请人 | 来源 | 类型(首充/复充) | 基数 | 比例 | 返利额度 | 状态 | 时间；状态筛选（待审核/已通过/已拒绝/全部），行级+批量 通过/拒绝，拒绝可填原因。
- Tab2 邀请记录：邀请人 | 被邀请人 | 注册时间 | 首充状态(暂未首充/已首充) | 累计产生返利；支持用户名搜索（管理端显示完整用户名，不脱敏）。
- 实现风格完全仿照 `features/redemption-codes/`（@tanstack/react-table + react-query）。

### 4.3 原项目改动清单（前端）

| 文件 | 改动 | 性质 |
|------|------|------|
| 侧边栏菜单数据文件（实现时定位，components/layout 下） | personal 区块 + promotion 菜单项；admin 区块 + affiliate-admin 菜单项 | 数组追加 |
| `features/system-settings/maintenance/config.ts` | `SIDEBAR_MODULES_DEFAULT.personal` + `promotion: true`；admin 区块同理 | 单行×2 |
| `features/system-settings/maintenance/sidebar-modules-section.tsx` | 模块开关文案 +2 条 | 对象追加 |
| `features/system-settings/billing/index.tsx` | 默认值 +5 个 key | 对象追加 |
| `features/system-settings/billing/section-registry.tsx` | BILLING_SECTIONS +1 条目 | 数组追加 |
| `features/system-settings/types.ts` | BillingSettings 类型 +5 字段 | 类型追加 |
| i18n locales | 新增中英文案（跑 `npm run i18n:sync`） | 追加 |
| `routeTree.gen.ts` | 构建时自动生成，无需手改 | 自动 |

---

## 5. 关键边界与规则汇总

| 场景 | 行为 |
|------|------|
| 用户无邀请人（InviterId=0） | 不产生返利 |
| 功能开关关闭 / 合规未确认 | 不产生返利（已产生的待审核记录仍可正常审核） |
| 首充比例=20、后续比例=0 | 只返首充，后续充值不返 |
| webhook 重试 / 并发回调 | 订单状态翻转幂等 + `(source_type, source_id)` 唯一索引，双重防重 |
| 人工审核模式下切回自动 | 存量待审核记录也会被后台任务按延迟规则自动通过 |
| 自动审核延迟期内（冷却中） | 记录保持待审核，用户端计入"待确认"；管理员仍可提前手动通过/拒绝 |
| 邀请人账号被删除/封禁 | 创建记录前校验邀请人状态，非正常状态跳过；审核时再次校验，异常则拒绝 |
| 返利记录被拒绝后 | 不计入"总收入"；该笔如是首充，下一笔充值仍按首充比例（因拒绝记录不参与首充判定） |
| 返利额度取整 | 向下取整（floor），不足 1 quota 不发放 |
| 自动审核失败（DB 错误等） | 记录保持待审核，管理员可后台手动通过，不丢数据 |

---

## 6. 实施顺序

1. **后端模块**：`affiliate/` 包（setting → model → service → controller → router）
2. **后端挂钩**：`model/affiliate_hook.go` + 7 处单行挂钩 + main/router 集成 3 行
3. **前端用户页**：`features/promotion/` + 路由 + 侧边栏
4. **前端管理页**：`features/affiliate-admin/` + 路由 + 侧边栏
5. **前端设置**：affiliate-settings-section + billing 注册
6. **i18n** 文案同步
7. **验证**：`go build ./...`、`go vet`；web 目录 `npm run typecheck && npm run build`

---

## 7. 待确认问题（默认按推荐值实施）

| # | 问题 | 推荐默认值 |
|---|------|-----------|
| Q1 | 管理员补单（AdminCompleteTopUp）是否也触发返利？ | **是**（补单本质是充值到账） |
| Q2 | 返利统计的金额展示单位 | 跟随系统现有额度显示设置（USD/自定义货币） |
| Q3 | 被邀请人列表用户名脱敏 | **脱敏**（如 `ab***23`） |
| Q4 | 首充判定是否追溯模块启用前的历史充值 | **不追溯**，启用后第一笔视为首充 |
