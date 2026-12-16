/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { api } from '@/lib/api'

// ============================================================================
// Promotion (Affiliate Rebate) - User Side
// ============================================================================

export interface ApiResponse<T = unknown> {
  success: boolean
  message: string
  data?: T
}

export interface PageData<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

// Summary statistics for the current user's referral program
export interface PromotionSummary {
  enabled: boolean
  first_rebate_ratio: number
  repeat_rebate_ratio: number
  audit_mode: string
  auto_audit_delay_minutes: number
  pending_quota: number
  total_quota: number
  invitee_count: number
  aff_quota: number
  aff_code: string
}

// Invited user entry (username is masked by backend)
export interface InviteeItem {
  user_id: number
  username: string
  inviter_id?: number
  inviter_username?: string
  registered_at: number
  first_charged: boolean
  total_rebate: number
  total_consumption: number
  total_topup: number
  topup_count: number
  month_topup: number
}

// Rebate record entry
export interface RebateItem {
  id: number
  inviter_id: number
  invitee_id: number
  source_type: string
  source_id: string
  base_quota: number
  ratio: number
  rebate_quota: number
  is_first: boolean
  status: number
  created_at: number
  reviewed_at: number
  reviewer_id: number
  remark: string
  inviter_username?: string
  invitee_username: string
}

export interface PageParams {
  p?: number
  page_size?: number
}

// Get referral program summary
export async function getPromotionSummary(): Promise<
  ApiResponse<PromotionSummary>
> {
  const res = await api.get('/api/affiliate/summary')
  return res.data
}

// Get invited users list (masked)
export async function getPromotionInvitees(
  params: PageParams = {}
): Promise<ApiResponse<PageData<InviteeItem>>> {
  const { p = 1, page_size = 10 } = params
  const res = await api.get(`/api/affiliate/invitees?p=${p}&page_size=${page_size}`)
  return res.data
}

// Get my rebate records (masked)
export async function getPromotionRebates(
  params: PageParams = {}
): Promise<ApiResponse<PageData<RebateItem>>> {
  const { p = 1, page_size = 10 } = params
  const res = await api.get(`/api/affiliate/rebates?p=${p}&page_size=${page_size}`)
  return res.data
}
