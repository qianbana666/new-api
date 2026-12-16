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
import { useTranslation } from 'react-i18next'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatQuotaWithCurrency } from '@/lib/currency'
import { cn } from '@/lib/utils'

import { API_KEY_STATUS } from '../constants'
import type { ApiKey } from '../types'

type ApiKeyQuotaCellProps = {
  apiKey: ApiKey
  now: number
  variant?: 'table' | 'card'
}

export function ApiKeyQuotaCell(props: ApiKeyQuotaCellProps) {
  const { t } = useTranslation()
  const used = props.apiKey.used_quota
  const remaining = props.apiKey.remain_quota
  const total = used + remaining
  const percentage = total > 0 ? (remaining / total) * 100 : 0
  const formattedUsed = formatQuotaWithCurrency(used)
  const formattedRemaining = formatQuotaWithCurrency(remaining)
  const formattedTotal = formatQuotaWithCurrency(total)
  const isInactive =
    props.apiKey.status !== API_KEY_STATUS.ENABLED ||
    remaining <= 0 ||
    (props.apiKey.expired_time !== -1 &&
      props.apiKey.expired_time * 1000 <= props.now)

  return (
    <Tooltip>
      <TooltipTrigger render={<div className='space-y-1' />}>
        <div className='text-xs'>
          {props.apiKey.unlimited_quota ? (
            <span
              className={
                isInactive
                  ? 'text-muted-foreground font-medium'
                  : 'font-medium'
              }
            >
              {t('Unlimited')}
            </span>
          ) : (
            <>
              <span
                className={cn(
                  'font-medium tabular-nums',
                  remaining < 0 && 'text-destructive',
                  remaining === 0 && 'text-muted-foreground'
                )}
              >
                {formattedRemaining}
              </span>
              <span className='text-muted-foreground tabular-nums'>
                {' '}
                / {formattedTotal}
              </span>
            </>
          )}
        </div>
        <div className='text-muted-foreground text-xs'>
          {t('Used:')} {formattedUsed}
        </div>
      </TooltipTrigger>
      <TooltipContent>
        <div className='space-y-1 text-xs'>
          <div>
            {t('Used:')} {formattedUsed}
          </div>
          {!props.apiKey.unlimited_quota && (
            <>
              <div>
                {t('Remaining:')} {formattedRemaining} ({percentage.toFixed(1)}
                %)
              </div>
              <div>
                {t('Total:')} {formattedTotal}
              </div>
            </>
          )}
        </div>
      </TooltipContent>
    </Tooltip>
  )
}
