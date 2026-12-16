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
import { useQuery } from '@tanstack/react-query'
import i18next from 'i18next'
import { ChevronLeft, ChevronRight, Megaphone } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { CopyButton } from '@/components/copy-button'
import { SectionPageLayout } from '@/components/layout'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { IconBadge } from '@/components/ui/icon-badge'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { transferAffiliateQuota } from '@/features/wallet/api'
import { TransferDialog } from '@/features/wallet/components/dialogs/transfer-dialog'
import { generateAffiliateLink } from '@/features/wallet/lib'
import { getSelf } from '@/lib/api'
import { formatQuotaWithCurrency } from '@/lib/currency'
import { formatQuota, formatTimestampToDate } from '@/lib/format'
import { cn } from '@/lib/utils'

import {
  getPromotionInvitees,
  getPromotionRebates,
  getPromotionSummary,
} from './api'
import { REBATE_STATUS } from './constants'
import {
  getReferralRatioStats,
  getReferralRebateDescription,
  getStatsGridClass,
} from './lib'

const PAGE_SIZE = 10

// ============================================================================
// Summary card: statistics + referral link + transfer to balance
// ============================================================================

function PromotionSummaryCard({
  onTransferred,
}: {
  onTransferred: () => void
}) {
  const { t } = useTranslation()
  const [transferOpen, setTransferOpen] = useState(false)
  const [transferring, setTransferring] = useState(false)

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['promotion-summary'],
    queryFn: async () => {
      const result = await getPromotionSummary()
      if (!result.success) {
        toast.error(result.message || t('Failed to load referral summary'))
        return null
      }
      return result.data ?? null
    },
  })

  const handleTransfer = useCallback(
    async (quota: number): Promise<boolean> => {
      try {
        setTransferring(true)
        const response = await transferAffiliateQuota({ quota })
        if (response.success) {
          toast.success(response.message || i18next.t('Transfer successful'))
          await getSelf()
          await refetch()
          onTransferred()
          return true
        }
        toast.error(response.message || i18next.t('Transfer failed'))
        return false
      } catch (_error) {
        toast.error(i18next.t('Transfer failed'))
        return false
      } finally {
        setTransferring(false)
      }
    },
    [onTransferred, refetch]
  )

  if (isLoading) {
    return (
      <Card data-card-hover='false' className='bg-muted/20 py-0'>
        <CardContent className='grid gap-4 p-3 sm:p-4'>
          <Skeleton className='h-5 w-32' />
          <Skeleton className='h-14 rounded-lg' />
          <Skeleton className='h-10 rounded-lg' />
        </CardContent>
      </Card>
    )
  }

  const summary = data
  const affiliateLink = summary?.aff_code
    ? generateAffiliateLink(summary.aff_code)
    : ''
  const hasRewards = (summary?.aff_quota ?? 0) > 0
  const stats: Array<[string, string]> = [
    [t('Pending Review'), formatQuota(summary?.pending_quota ?? 0)],
    [t('Total Earned'), formatQuota(summary?.total_quota ?? 0)],
    [t('Invites'), String(summary?.invitee_count ?? 0)],
    [t('Available'), formatQuota(summary?.aff_quota ?? 0)],
    ...getReferralRatioStats(t, summary),
  ]

  return (
    <>
      <Card data-card-hover='false' className='bg-muted/20 py-0'>
        <CardContent className='grid gap-3 p-3 sm:gap-4 sm:p-4'>
          <div className='flex min-w-0 items-center gap-2.5'>
            <IconBadge tone='chart-3'>
              <Megaphone />
            </IconBadge>
            <div className='min-w-0'>
              <h3 className='truncate text-sm font-semibold'>
                {t('Referral Program')}
              </h3>
              <p className='text-muted-foreground line-clamp-2 text-xs'>
                {getReferralRebateDescription(t, summary)}
              </p>
            </div>
          </div>

          <div className={getStatsGridClass(stats.length)}>
            {stats.map(([label, value]) => (
              <div key={label}>
                <div className='text-muted-foreground truncate text-[10px] font-medium tracking-wider uppercase'>
                  {label}
                </div>
                <div className='mt-0.5 truncate text-sm font-semibold tabular-nums'>
                  {value}
                </div>
              </div>
            ))}
          </div>

          <div className='flex items-center gap-2'>
            <Input
              value={affiliateLink}
              readOnly
              className='border-muted bg-background/70 h-9 min-w-0 flex-1 font-mono text-xs'
            />
            <CopyButton
              value={affiliateLink}
              variant='outline'
              className='bg-background size-9 shrink-0'
              iconClassName='size-4'
              tooltip={t('Copy referral link')}
              aria-label={t('Copy referral link')}
            />
            {hasRewards && (
              <Button
                onClick={() => setTransferOpen(true)}
                className='h-9 shrink-0 px-3'
                size='sm'
              >
                {t('Transfer to Balance')}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <TransferDialog
        open={transferOpen}
        onOpenChange={setTransferOpen}
        onConfirm={handleTransfer}
        availableQuota={summary?.aff_quota ?? 0}
        transferring={transferring}
      />
    </>
  )
}

// ============================================================================
// Simple pagination footer shared by both lists
// ============================================================================

function ListPagination({
  page,
  total,
  onPageChange,
}: {
  page: number
  total: number
  onPageChange: (page: number) => void
}) {
  const { t } = useTranslation()
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  if (total <= PAGE_SIZE) return null

  return (
    <div className='flex items-center justify-end gap-2 pt-2'>
      <span className='text-muted-foreground text-xs'>
        {t('Page {{page}} of {{count}}', { page, count: pageCount })}
      </span>
      <Button
        variant='outline'
        size='icon'
        className='size-8'
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        aria-label={t('Previous page')}
      >
        <ChevronLeft className='size-4' />
      </Button>
      <Button
        variant='outline'
        size='icon'
        className='size-8'
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
        aria-label={t('Next page')}
      >
        <ChevronRight className='size-4' />
      </Button>
    </div>
  )
}

function ListSkeleton() {
  return (
    <div className='space-y-2'>
      {['a', 'b', 'c'].map((key) => (
        <Skeleton key={key} className='h-10 rounded-lg' />
      ))}
    </div>
  )
}

// ============================================================================
// Invited users list (masked usernames)
// ============================================================================

function InviteesList({ refreshTrigger }: { refreshTrigger: number }) {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)

  const { data: summary } = useQuery({
    queryKey: ['promotion-summary'],
    queryFn: async () => {
      const result = await getPromotionSummary()
      return result.data ?? null
    },
    staleTime: 60 * 1000,
  })
  const rebateRatio = summary?.repeat_rebate_ratio ?? summary?.first_rebate_ratio

  const { data, isLoading } = useQuery({
    queryKey: ['promotion-invitees', page, refreshTrigger],
    queryFn: async () => {
      const result = await getPromotionInvitees({
        p: page,
        page_size: PAGE_SIZE,
      })
      if (!result.success) {
        toast.error(result.message || t('Failed to load invited users'))
        return { items: [], total: 0 }
      }
      return {
        items: result.data?.items ?? [],
        total: result.data?.total ?? 0,
      }
    },
    placeholderData: (previousData) => previousData,
  })

  if (isLoading) return <ListSkeleton />

  const items = data?.items ?? []

  if (items.length === 0) {
    return (
      <p className='text-muted-foreground py-8 text-center text-sm'>
        {t('No invited users yet. Share your referral link to get started.')}
      </p>
    )
  }

  return (
    <div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className='w-[150px]'>{t('Friend')}</TableHead>
            <TableHead className='w-[170px]'>{t('Registered At')}</TableHead>
            <TableHead className='w-[130px] text-right'>
              {t('Total Top-up')}
            </TableHead>
            <TableHead className='w-[130px] text-right'>
              {t("This Month's Top-up")}
            </TableHead>
            <TableHead className='w-[140px] text-right'>
              {t('Total Rebate')}
            </TableHead>
            <TableHead className='w-[110px] pl-8'>{t('Status')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={`${item.username}-${item.registered_at}`}>
              <TableCell className='font-medium'>{item.username}</TableCell>
              <TableCell className='whitespace-nowrap font-mono text-sm'>
                {formatTimestampToDate(item.registered_at)}
              </TableCell>
              <TableCell className='text-right'>
                <div className='whitespace-nowrap font-mono text-sm'>
                  {formatQuotaWithCurrency(item.total_topup)}
                </div>
                <div className='text-muted-foreground whitespace-nowrap text-xs'>
                  {t('{{count}} top-up(s)', { count: item.topup_count })}
                </div>
              </TableCell>
              <TableCell className='text-right'>
                <span className='whitespace-nowrap font-mono text-sm'>
                  {formatQuotaWithCurrency(item.month_topup)}
                </span>
              </TableCell>
              <TableCell className='pr-6 text-right'>
                <div className='whitespace-nowrap font-mono text-sm font-medium text-green-600'>
                  {formatQuotaWithCurrency(item.total_rebate)}
                </div>
                {rebateRatio != null && item.total_rebate > 0 && (
                  <div className='text-muted-foreground whitespace-nowrap text-xs'>
                    {rebateRatio}%
                  </div>
                )}
              </TableCell>
              <TableCell className='pl-8'>
                <StatusBadge
                  label={item.first_charged ? t('Charged') : t('Not yet')}
                  variant={item.first_charged ? 'success' : 'neutral'}
                  copyable={false}
                  className='-ml-1.5'
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <ListPagination
        page={page}
        total={data?.total ?? 0}
        onPageChange={setPage}
      />
    </div>
  )
}

// ============================================================================
// Rebate records list
// ============================================================================

function RebatesList({ refreshTrigger }: { refreshTrigger: number }) {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)

  const { data: summary } = useQuery({
    queryKey: ['promotion-summary'],
    queryFn: async () => {
      const result = await getPromotionSummary()
      return result.data ?? null
    },
    staleTime: 60 * 1000,
  })

  const { data, isLoading } = useQuery({
    queryKey: ['promotion-rebates', page, refreshTrigger],
    queryFn: async () => {
      const result = await getPromotionRebates({
        p: page,
        page_size: PAGE_SIZE,
      })
      if (!result.success) {
        toast.error(result.message || t('Failed to load rebate records'))
        return { items: [], total: 0 }
      }
      return {
        items: result.data?.items ?? [],
        total: result.data?.total ?? 0,
      }
    },
    placeholderData: (previousData) => previousData,
  })

  if (isLoading) return <ListSkeleton />

  const items = data?.items ?? []

  if (items.length === 0) {
    return (
      <p className='text-muted-foreground py-8 text-center text-sm'>
        {t('No rebate records yet.')}
      </p>
    )
  }

  return (
    <div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className='w-[170px]'>{t('Time')}</TableHead>
            <TableHead className='w-[90px]'>{t('Type')}</TableHead>
            <TableHead className='w-[180px]'>{t('Top-up User')}</TableHead>
            <TableHead className='w-[150px] pr-16 text-right'>
              {t('Top-up Amount')}
            </TableHead>
            <TableHead className='w-[150px] pl-2'>{t('Top-up Type')}</TableHead>
            <TableHead className='text-right'>{t('Rebate Amount')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => {
            const isPending = item.status === REBATE_STATUS.PENDING
            const isRejected = item.status === REBATE_STATUS.REJECTED
            const autoDelay = summary?.auto_audit_delay_minutes ?? 0
            const showFreeze =
              isPending &&
              summary?.audit_mode === 'auto' &&
              autoDelay > 0 &&
              item.rebate_quota > 0
            const unlockTime =
              showFreeze && item.created_at > 0
                ? formatTimestampToDate(
                    item.created_at + autoDelay * 60
                  )
                : ''
            return (
              <TableRow key={item.id}>
                <TableCell className='whitespace-nowrap font-mono text-sm'>
                  {formatTimestampToDate(item.created_at)}
                </TableCell>
                <TableCell>
                  <StatusBadge
                    label={t('Direct referral')}
                    variant='success'
                    copyable={false}
                    className='-ml-1.5'
                  />
                </TableCell>
                <TableCell className='font-medium'>
                  {item.invitee_username}
                </TableCell>
                <TableCell className='pr-16 text-right'>
                  <div className='whitespace-nowrap font-mono text-sm'>
                    {formatQuotaWithCurrency(item.base_quota)}
                  </div>
                  <div className='text-muted-foreground text-xs'>
                    {item.source_type === 'redemption'
                      ? t('Redemption Code')
                      : t('Online top-up')}
                  </div>
                </TableCell>
                <TableCell>
                  <div className='flex items-center gap-1.5'>
                    <Badge
                      variant='secondary'
                      className={cn(
                        'px-2',
                        item.is_first
                          ? 'bg-warning/15 text-warning'
                          : 'bg-info/10 text-info'
                      )}
                    >
                      {item.is_first ? t('First') : t('Repeat')}
                    </Badge>
                    <span className='text-muted-foreground text-sm tabular-nums'>
                      {item.ratio}%
                    </span>
                  </div>
                </TableCell>
                <TableCell className='text-right'>
                  <div
                    className={cn(
                      'whitespace-nowrap font-mono text-sm font-medium',
                      isRejected
                        ? 'text-muted-foreground line-through'
                        : 'text-green-600'
                    )}
                  >
                    +{formatQuotaWithCurrency(item.rebate_quota)}
                  </div>
                  {isRejected && (
                    <div className='text-destructive text-xs'>
                      {t('Rejected')}
                    </div>
                  )}
                  {isPending && !showFreeze && (
                    <div className='text-warning text-xs'>
                      {t('Pending Review')}
                    </div>
                  )}
                  {showFreeze && (
                    <div className='text-xs text-orange-500'>
                      {t('Observation freeze - unlocks {{time}}', {
                        time: unlockTime,
                      })}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <ListPagination
        page={page}
        total={data?.total ?? 0}
        onPageChange={setPage}
      />
    </div>
  )
}

// ============================================================================
// Page
// ============================================================================

export function Promotion() {
  const { t } = useTranslation()
  const [activeTab, setActiveTab] = useState<'invitees' | 'rebates'>(
    'invitees'
  )
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  const handleTransferred = useCallback(() => {
    setRefreshTrigger((value) => value + 1)
  }, [])

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>
        {t('Referral Program')}
      </SectionPageLayout.Title>
      <SectionPageLayout.Content>
        <div className='flex flex-col gap-4'>
          <PromotionSummaryCard onTransferred={handleTransferred} />

          <Tabs
            value={activeTab}
            onValueChange={(value) =>
              setActiveTab(value as 'invitees' | 'rebates')
            }
          >
            <TabsList>
              <TabsTrigger value='invitees'>{t('Invited Users')}</TabsTrigger>
              <TabsTrigger value='rebates'>{t('Rebate Records')}</TabsTrigger>
            </TabsList>
          </Tabs>

          <Card data-card-hover='false' className='py-0'>
            <CardContent className='p-3 sm:p-4'>
              {activeTab === 'invitees' ? (
                <InviteesList refreshTrigger={refreshTrigger} />
              ) : (
                <RebatesList refreshTrigger={refreshTrigger} />
              )}
            </CardContent>
          </Card>
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
