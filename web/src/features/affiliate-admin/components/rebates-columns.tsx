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
import { type ColumnDef } from '@tanstack/react-table'
import { useTranslation } from 'react-i18next'

import { StatusBadge } from '@/components/status-badge'
import { TableId } from '@/components/table-id'
import { Checkbox } from '@/components/ui/checkbox'
import type { RebateItem } from '@/features/promotion/api'
import { REBATE_STATUSES } from '@/features/promotion/constants'
import { formatQuota, formatTimestampToDate } from '@/lib/format'

export function useRebatesColumns(): ColumnDef<RebateItem>[] {
  const { t } = useTranslation()
  return [
    {
      id: 'select',
      header: ({ table }) => (
        <Checkbox
          checked={table.getIsAllPageRowsSelected()}
          indeterminate={table.getIsSomePageRowsSelected()}
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label={t('Select all')}
          className='translate-y-[2px]'
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label={t('Select row')}
          className='translate-y-[2px]'
        />
      ),
      enableSorting: false,
      enableHiding: false,
      size: 40,
    },
    {
      accessorKey: 'id',
      header: t('ID'),
      meta: { mobileHidden: true },
      cell: ({ row }) => (
        <TableId value={row.getValue('id') as number} className='w-[60px]' />
      ),
      size: 70,
    },
    {
      accessorKey: 'inviter_username',
      header: t('Inviter'),
      meta: { mobileTitle: true },
      cell: ({ row }) => (
        <span className='font-medium'>{row.original.inviter_username}</span>
      ),
      size: 130,
    },
    {
      accessorKey: 'invitee_username',
      header: t('Invitee'),
      cell: ({ row }) => (
        <span className='font-medium'>{row.original.invitee_username}</span>
      ),
      size: 130,
    },
    {
      accessorKey: 'source_type',
      header: t('Source'),
      meta: { mobileHidden: true },
      cell: ({ row }) => {
        const rebate = row.original
        return (
          <span className='text-sm'>
            {rebate.is_first ? t('First') : t('Repeat')}
          </span>
        )
      },
      size: 120,
    },
    {
      accessorKey: 'base_quota',
      header: t('Base Amount'),
      meta: { mobileHidden: true },
      cell: ({ row }) => (
        <span className='font-mono text-sm'>
          {formatQuota(row.original.base_quota)}
        </span>
      ),
      size: 110,
    },
    {
      accessorKey: 'ratio',
      header: t('Ratio'),
      meta: { mobileHidden: true },
      cell: ({ row }) => (
        <span className='font-mono text-sm'>{row.original.ratio}%</span>
      ),
      size: 80,
    },
    {
      accessorKey: 'rebate_quota',
      header: t('Rebate'),
      cell: ({ row }) => (
        <StatusBadge
          label={formatQuota(row.original.rebate_quota)}
          variant='neutral'
          copyable={false}
          className='-ml-1.5'
        />
      ),
      size: 110,
    },
    {
      accessorKey: 'status',
      header: t('Status'),
      meta: { mobileBadge: true },
      cell: ({ row }) => {
        const statusConfig = REBATE_STATUSES[row.original.status]
        if (!statusConfig) return null
        return (
          <StatusBadge
            label={t(statusConfig.labelKey)}
            variant={statusConfig.variant}
            copyable={false}
            className='-ml-1.5'
          />
        )
      },
      filterFn: (row, id, value) => {
        return value.includes(String(row.getValue(id)))
      },
      size: 120,
    },
    {
      accessorKey: 'created_at',
      header: t('Created'),
      meta: { mobileHidden: true },
      cell: ({ row }) => (
        <div className='min-w-[150px] font-mono text-sm'>
          {formatTimestampToDate(row.original.created_at)}
        </div>
      ),
      size: 170,
    },
    {
      accessorKey: 'remark',
      header: t('Remark'),
      meta: { mobileHidden: true },
      cell: ({ row }) => {
        const remark = row.original.remark
        if (!remark) {
          return <span className='text-muted-foreground text-sm'>-</span>
        }
        return (
          <span className='text-muted-foreground line-clamp-1 max-w-[200px] text-sm'>
            {remark}
          </span>
        )
      },
      size: 160,
    },
  ]
}
