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

import type {
  ApiResponse,
  InviteeItem,
  PageData,
  RebateItem,
} from '@/features/promotion/api'

// ============================================================================
// Affiliate Rebate Management - Admin Side
// ============================================================================

export interface AdminGetRebatesParams {
  p?: number
  page_size?: number
  status?: string
  user_id?: string
}

export interface AdminGetInvitationsParams {
  p?: number
  page_size?: number
  keyword?: string
}

export interface ReviewResult {
  succeeded: number
  failed: number
  error?: string
}

// Get rebate records (optionally filtered by status / inviter id)
export async function adminGetRebates(
  params: AdminGetRebatesParams = {}
): Promise<ApiResponse<PageData<RebateItem>>> {
  const { p = 1, page_size = 10, status = '', user_id = '' } = params
  const queryParams = new URLSearchParams()
  queryParams.set('p', String(p))
  queryParams.set('page_size', String(page_size))
  if (status) queryParams.set('status', status)
  if (user_id) queryParams.set('user_id', user_id)
  const res = await api.get(
    `/api/affiliate/admin/rebates?${queryParams.toString()}`
  )
  return res.data
}

// Batch approve rebate records
export async function adminApproveRebates(
  ids: number[],
  remark = ''
): Promise<ApiResponse<ReviewResult>> {
  const res = await api.post('/api/affiliate/admin/rebates/approve', {
    ids,
    remark,
  })
  return res.data
}

// Batch reject rebate records
export async function adminRejectRebates(
  ids: number[],
  remark = ''
): Promise<ApiResponse<ReviewResult>> {
  const res = await api.post('/api/affiliate/admin/rebates/reject', {
    ids,
    remark,
  })
  return res.data
}

// Get invitation relationships (who invited whom)
export async function adminGetInvitations(
  params: AdminGetInvitationsParams = {}
): Promise<ApiResponse<PageData<InviteeItem>>> {
  const { p = 1, page_size = 10, keyword = '' } = params
  const queryParams = new URLSearchParams()
  queryParams.set('p', String(p))
  queryParams.set('page_size', String(page_size))
  if (keyword) queryParams.set('keyword', keyword)
  const res = await api.get(
    `/api/affiliate/admin/invitations?${queryParams.toString()}`
  )
  return res.data
}
