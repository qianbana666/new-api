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
import { getRouteApi } from '@tanstack/react-router'
import type { Table } from '@tanstack/react-table'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/confirm-dialog'
import {
  DataTableBulkActions as BulkActionsToolbar,
  DataTablePage,
  useDataTable,
} from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { RebateItem } from '@/features/promotion/api'
import { REBATE_STATUS } from '@/features/promotion/constants'
import { useMediaQuery } from '@/hooks'
import { useTableUrlState } from '@/hooks/use-table-url-state'

import {
  adminApproveRebates,
  adminGetRebates,
  adminRejectRebates,
} from '../api'
import { useRebatesColumns } from './rebates-columns'

const route = getRouteApi('/_authenticated/affiliate/$section')

// ============================================================================
// Bulk review actions (approve / reject selected pending rebates)
// ============================================================================

function RebatesBulkActions({
  table,
  onReview,
}: {
  table: Table<RebateItem>
  onReview: (approve: boolean, rebates: RebateItem[]) => void
}) {
  const { t } = useTranslation()
  const selectedRows = table.getSelectedRowModel().rows

  const pendingRebates = useMemo(
    () =>
      selectedRows
        .map((row) => row.original)
        .filter((rebate) => rebate.status === REBATE_STATUS.PENDING),
    [selectedRows]
  )

  return (
    <BulkActionsToolbar table={table} entityName={t('rebate record')}>
      <Button
        variant='outline'
        size='sm'
        className='h-8'
        disabled={pendingRebates.length === 0}
        onClick={() => onReview(true, pendingRebates)}
      >
        {t('Approve')}
      </Button>
      <Button
        variant='destructive'
        size='sm'
        className='h-8'
        disabled={pendingRebates.length === 0}
        onClick={() => onReview(false, pendingRebates)}
      >
        {t('Reject')}
      </Button>
    </BulkActionsToolbar>
  )
}

// ============================================================================
// Rebates table
// ============================================================================

export function RebatesTable() {
  const { t } = useTranslation()
  const columns = useRebatesColumns()
  const isMobile = useMediaQuery('(max-width: 640px)')
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  // Review dialog state
  const [reviewTarget, setReviewTarget] = useState<{
    approve: boolean
    rebates: RebateItem[]
  } | null>(null)
  const [remark, setRemark] = useState('')
  const [reviewing, setReviewing] = useState(false)

  const {
    columnFilters,
    onColumnFiltersChange,
    pagination,
    onPaginationChange,
    ensurePageInRange,
  } = useTableUrlState({
    search: route.useSearch(),
    navigate: route.useNavigate(),
    pagination: { defaultPage: 1, defaultPageSize: isMobile ? 10 : 20 },
    columnFilters: [{ columnId: 'status', searchKey: 'status', type: 'array' }],
  })

  const statusFilter =
    (columnFilters.find((filter) => filter.id === 'status')?.value as
      | string[]
      | undefined) ?? []
  const statusFilterValue = statusFilter[0] ?? ''

  const { data, isLoading, isFetching } = useQuery({
    queryKey: [
      'affiliate-admin-rebates',
      pagination.pageIndex + 1,
      pagination.pageSize,
      statusFilterValue,
      refreshTrigger,
    ],
    queryFn: async () => {
      const result = await adminGetRebates({
        p: pagination.pageIndex + 1,
        page_size: pagination.pageSize,
        status: statusFilterValue,
      })
      if (!result.success) {
        toast.error(result.message || t('Failed to load rebate records'))
        return { items: [], total: 0 }
      }
      return {
        items: result.data?.items || [],
        total: result.data?.total || 0,
      }
    },
    placeholderData: (previousData) => previousData,
  })

  const rebates = data?.items || []

  const { table } = useDataTable({
    data: rebates,
    columns,
    enableRowSelection: true,
    columnFilters,
    pagination,
    onPaginationChange,
    onColumnFiltersChange,
    manualPagination: true,
    manualFiltering: true,
    totalCount: data?.total || 0,
    ensurePageInRange,
  })

  const statusOptions = useMemo(
    () => [
      { label: t('Pending Review'), value: String(REBATE_STATUS.PENDING) },
      { label: t('Approved'), value: String(REBATE_STATUS.APPROVED) },
      { label: t('Rejected'), value: String(REBATE_STATUS.REJECTED) },
    ],
    [t]
  )

  const handleReview = async () => {
    if (!reviewTarget) return
    const ids = reviewTarget.rebates.map((rebate) => rebate.id)
    try {
      setReviewing(true)
      const result = reviewTarget.approve
        ? await adminApproveRebates(ids, remark)
        : await adminRejectRebates(ids, remark)
      if (!result.success) {
        toast.error(result.message || t('Review failed'))
        return
      }
      const { succeeded = 0, failed = 0, error } = result.data ?? {}
      if (failed > 0) {
        toast.warning(
          t('{{succeeded}} succeeded, {{failed}} failed', {
            succeeded,
            failed,
          }) + (error ? `: ${error}` : '')
        )
      } else {
        toast.success(
          reviewTarget.approve
            ? t('{{count}} rebate(s) approved', { count: succeeded })
            : t('{{count}} rebate(s) rejected', { count: succeeded })
        )
      }
      table.resetRowSelection()
      setReviewTarget(null)
      setRemark('')
      setRefreshTrigger((value) => value + 1)
    } catch (_error) {
      toast.error(t('Review failed'))
    } finally {
      setReviewing(false)
    }
  }

  return (
    <>
      <DataTablePage
        table={table}
        columns={columns}
        isLoading={isLoading}
        isFetching={isFetching}
        emptyTitle={t('No Rebate Records Found')}
        emptyDescription={t(
          'Rebate records will appear here once invited users top up.'
        )}
        skeletonKeyPrefix='affiliate-rebates-skeleton'
        applyHeaderSize
        toolbarProps={{
          filters: [
            {
              columnId: 'status',
              title: t('Status'),
              options: statusOptions,
              singleSelect: true,
            },
          ],
        }}
        bulkActions={
          <RebatesBulkActions
            table={table}
            onReview={(approve, pendingRebates) => {
              setRemark('')
              setReviewTarget({ approve, rebates: pendingRebates })
            }}
          />
        }
      />

      <ConfirmDialog
        open={reviewTarget !== null}
        onOpenChange={(open) => {
          if (!open) setReviewTarget(null)
        }}
        title={
          reviewTarget?.approve ? t('Approve Rebates') : t('Reject Rebates')
        }
        desc={
          reviewTarget?.approve
            ? t(
                'Approve {{count}} pending rebate record(s)? The rebate quota will be credited to the inviter.',
                { count: reviewTarget?.rebates.length ?? 0 }
              )
            : t(
                'Reject {{count}} pending rebate record(s)? This cannot be undone.',
                { count: reviewTarget?.rebates.length ?? 0 }
              )
        }
        destructive={!reviewTarget?.approve}
        isLoading={reviewing}
        handleConfirm={handleReview}
      >
        <Textarea
          value={remark}
          onChange={(event) => setRemark(event.target.value)}
          placeholder={t('Remark (optional)')}
          rows={3}
        />
      </ConfirmDialog>
    </>
  )
}
