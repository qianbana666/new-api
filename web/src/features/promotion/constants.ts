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
import type { StatusVariant } from '@/components/status-badge'

// ============================================================================
// Rebate status metadata (shared by user promotion page & admin review page)
// ============================================================================

export const REBATE_STATUS = {
  PENDING: 1,
  APPROVED: 2,
  REJECTED: 3,
} as const

export const REBATE_STATUSES: Record<
  number,
  { labelKey: string; variant: StatusVariant }
> = {
  [REBATE_STATUS.PENDING]: { labelKey: 'Pending Review', variant: 'warning' },
  [REBATE_STATUS.APPROVED]: { labelKey: 'Approved', variant: 'success' },
  [REBATE_STATUS.REJECTED]: { labelKey: 'Rejected', variant: 'danger' },
}
