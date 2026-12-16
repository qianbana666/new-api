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
import type { TFunction } from 'i18next'

import type { PromotionSummary } from './api'

// ============================================================================
// Shared helpers for the referral program (promotion page / wallet card)
// ============================================================================

// Build the referral rebate description based on the configured ratios.
// Ratios that are 0 are omitted from the text.
export function getReferralRebateDescription(
  t: TFunction,
  summary: PromotionSummary | null | undefined
): string {
  if (!summary?.enabled) {
    return t('Referral rebate is currently disabled by the administrator.')
  }
  const first = summary.first_rebate_ratio
  const repeat = summary.repeat_rebate_ratio
  if (first > 0 && repeat > 0) {
    return t(
      'Earn {{first}}% rebate on the first top-up and {{repeat}}% on subsequent top-ups made by users you invite.',
      { first, repeat }
    )
  }
  if (first > 0) {
    return t('Earn {{first}}% rebate on the first top-up made by users you invite.', {
      first,
    })
  }
  if (repeat > 0) {
    return t('Earn {{ratio}}% rebate on top-ups made by users you invite.', {
      ratio: repeat,
    })
  }
  return t(
    'Earn rewards when users join through your referral link. Transfer accumulated rewards to your balance anytime.'
  )
}

// Extra stat entries for the configured rebate ratios ([label, value] pairs).
// A ratio of 0 is omitted; returns nothing when the program is disabled.
export function getReferralRatioStats(
  t: TFunction,
  summary: PromotionSummary | null | undefined
): Array<[string, string]> {
  const stats: Array<[string, string]> = []
  if (!summary?.enabled) return stats
  if (summary.first_rebate_ratio > 0) {
    stats.push([t('First Rebate'), `${summary.first_rebate_ratio}%`])
  }
  if (summary.repeat_rebate_ratio > 0) {
    stats.push([t('Repeat Rebate'), `${summary.repeat_rebate_ratio}%`])
  }
  return stats
}

// Tailwind needs literal class names, so map the stat count explicitly.
export function getStatsGridClass(count: number): string {
  const colsClass =
    { 4: 'sm:grid-cols-4', 5: 'sm:grid-cols-5', 6: 'sm:grid-cols-6' }[count] ??
    'sm:grid-cols-4'
  return `grid grid-cols-2 gap-1.5 text-center ${colsClass}`
}
