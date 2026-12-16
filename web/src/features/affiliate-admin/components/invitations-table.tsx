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
import type { ColumnDef } from '@tanstack/react-table'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { StatusBadge } from '@/components/status-badge'
import { TableId } from '@/components/table-id'
import { DataTablePage, useDataTable } from '@/components/data-table'
import type { InviteeItem } from '@/features/promotion/api'
import { useMediaQuery } from '@/hooks'
import { useTableUrlState } from '@/hooks/use-table-url-state'
import { formatQuota, formatTimestampToDate } from '@/lib/format'

import { adminGetInvitations } from '../api'

const route = getRouteApi('/_authenticated/affiliate/$section')

function useInvitationsColumns(): ColumnDef<InviteeItem>[] {
  const { t } = useTranslation()
  return [
    {
      accessorKey: 'user_id',
      header: t('ID'),
      meta: { mobileHidden: true },
      cell: ({ row }) => (
        <TableId
          value={row.getValue('user_id') as number}
          className='w-[60px]'
        />
      ),
      size: 70,
    },
    {
      accessorKey: 'username',
      header: t('Invitee'),
      meta: { mobileTitle: true },
      cell: ({ row }) => (
        <span className='font-medium'>{row.original.username}</span>
      ),
      size: 150,
    },
    {
      accessorKey: 'inviter_username',
      header: t('Inviter'),
      cell: ({ row }) => {
        const inviterUsername = row.original.inviter_username
        if (!inviterUsername) {
          return <span className='text-muted-foreground text-sm'>-</span>
        }
        return (
          <span className='font-medium'>
            {inviterUsername}
            <span className='text-muted-foreground ml-1 text-xs'>
              #{row.original.inviter_id}
            </span>
          </span>
        )
      },
      size: 150,
    },
    {
      accessorKey: 'registered_at',
      header: t('Registered At'),
      meta: { mobileHidden: true },
      cell: ({ row }) => (
        <div className='min-w-[150px] font-mono text-sm'>
          {formatTimestampToDate(row.original.registered_at)}
        </div>
      ),
      size: 170,
    },
    {
      accessorKey: 'first_charged',
      header: t('First Top-up'),
      meta: { mobileBadge: true },
      cell: ({ row }) => (
        <StatusBadge
          label={row.original.first_charged ? t('Charged') : t('Not yet')}
          variant={row.original.first_charged ? 'success' : 'neutral'}
          copyable={false}
          className='-ml-1.5'
        />
      ),
      size: 110,
    },
    {
      accessorKey: 'total_rebate',
      header: t('Total Rebate'),
      cell: ({ row }) => (
        <span className='font-mono text-sm'>
          {formatQuota(row.original.total_rebate)}
        </span>
      ),
      size: 110,
    },
  ]
}

export function InvitationsTable() {
  const { t } = useTranslation()
  const columns = useInvitationsColumns()
  const isMobile = useMediaQuery('(max-width: 640px)')

  const {
    globalFilter,
    onGlobalFilterChange,
    pagination,
    onPaginationChange,
    ensurePageInRange,
  } = useTableUrlState({
    search: route.useSearch(),
    navigate: route.useNavigate(),
    pagination: { defaultPage: 1, defaultPageSize: isMobile ? 10 : 20 },
    globalFilter: { enabled: true, key: 'filter' },
  })

  const { data, isLoading, isFetching } = useQuery({
    queryKey: [
      'affiliate-admin-invitations',
      pagination.pageIndex + 1,
      pagination.pageSize,
      globalFilter,
    ],
    queryFn: async () => {
      const result = await adminGetInvitations({
        p: pagination.pageIndex + 1,
        page_size: pagination.pageSize,
        keyword: globalFilter?.trim() || '',
      })
      if (!result.success) {
        toast.error(result.message || t('Failed to load invitation records'))
        return { items: [], total: 0 }
      }
      return {
        items: result.data?.items || [],
        total: result.data?.total || 0,
      }
    },
    placeholderData: (previousData) => previousData,
  })

  const invitations = data?.items || []

  const { table } = useDataTable({
    data: invitations,
    columns,
    globalFilter,
    pagination,
    onPaginationChange,
    onGlobalFilterChange,
    manualPagination: true,
    manualFiltering: true,
    totalCount: data?.total || 0,
    ensurePageInRange,
  })

  return (
    <DataTablePage
      table={table}
      columns={columns}
      isLoading={isLoading}
      isFetching={isFetching}
      emptyTitle={t('No Invitation Records Found')}
      emptyDescription={t(
        'Invitation relationships will appear here once users register via referral links.'
      )}
      skeletonKeyPrefix='affiliate-invitations-skeleton'
      applyHeaderSize
      toolbarProps={{
        searchPlaceholder: t('Search by username...'),
      }}
    />
  )
}
