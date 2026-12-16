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
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

import { InvitationsTable } from './components/invitations-table'
import { RebatesTable } from './components/rebates-table'

const route = getRouteApi('/_authenticated/affiliate/$section')

export const AFFILIATE_SECTIONS = ['rebates', 'invitations'] as const

export type AffiliateSectionId = (typeof AFFILIATE_SECTIONS)[number]

export function isAffiliateSectionId(
  value: string
): value is AffiliateSectionId {
  return (AFFILIATE_SECTIONS as readonly string[]).includes(value)
}

const SECTION_META: Record<AffiliateSectionId, { titleKey: string }> = {
  rebates: { titleKey: 'Rebate Review' },
  invitations: { titleKey: 'Invitation Records' },
}

export function AffiliateAdmin() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const params = route.useParams()
  const activeSection: AffiliateSectionId =
    params.section && isAffiliateSectionId(params.section)
      ? params.section
      : 'rebates'

  const handleSectionChange = useCallback(
    (section: string) => {
      void navigate({
        to: '/affiliate/$section',
        params: { section: section as AffiliateSectionId },
      })
    },
    [navigate]
  )

  return (
    <SectionPageLayout fixedContent>
      <SectionPageLayout.Title>
        {t('Referral Management')}
      </SectionPageLayout.Title>
      <SectionPageLayout.Content>
        <div className='flex h-full min-h-0 flex-col gap-4'>
          <Tabs value={activeSection} onValueChange={handleSectionChange}>
            <TabsList>
              {AFFILIATE_SECTIONS.map((section) => (
                <TabsTrigger key={section} value={section}>
                  {t(SECTION_META[section].titleKey)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className='min-h-0 flex-1'>
            {activeSection === 'rebates' ? (
              <RebatesTable />
            ) : (
              <InvitationsTable />
            )}
          </div>
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
