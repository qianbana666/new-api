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
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, type Resolver } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'

import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'

import {
  SettingsForm,
  SettingsSwitchContent,
  SettingsSwitchItem,
} from '../components/settings-form-layout'
import { SettingsPageFormActions } from '../components/settings-page-context'
import { SettingsSection } from '../components/settings-section'
import { useUpdateOption } from '../hooks/use-update-option'

const schema = z.object({
  enabled: z.boolean(),
  firstRebateRatio: z.coerce.number().min(0).max(100),
  repeatRebateRatio: z.coerce.number().min(0).max(100),
  auditMode: z.enum(['manual', 'auto']),
  autoAuditDelayMinutes: z.coerce.number().int().min(0),
})

type Values = z.infer<typeof schema>

export function AffiliateSettingsSection({
  defaultValues,
}: {
  defaultValues: {
    enabled: boolean
    firstRebateRatio: number
    repeatRebateRatio: number
    auditMode: string
    autoAuditDelayMinutes: number
  }
}) {
  const { t } = useTranslation()
  const updateOption = useUpdateOption()

  const form = useForm<Values>({
    resolver: zodResolver(schema) as unknown as Resolver<Values>,
    defaultValues: {
      enabled: defaultValues.enabled,
      firstRebateRatio: defaultValues.firstRebateRatio,
      repeatRebateRatio: defaultValues.repeatRebateRatio,
      auditMode: defaultValues.auditMode === 'auto' ? 'auto' : 'manual',
      autoAuditDelayMinutes: defaultValues.autoAuditDelayMinutes,
    },
  })

  const { isDirty, isSubmitting } = form.formState
  const enabled = form.watch('enabled')
  const auditMode = form.watch('auditMode')

  async function onSubmit(values: Values) {
    const updates: Array<{ key: string; value: string }> = []

    if (values.enabled !== defaultValues.enabled) {
      updates.push({
        key: 'affiliate_setting.enabled',
        value: String(values.enabled),
      })
    }

    if (values.firstRebateRatio !== defaultValues.firstRebateRatio) {
      updates.push({
        key: 'affiliate_setting.first_rebate_ratio',
        value: String(values.firstRebateRatio),
      })
    }

    if (values.repeatRebateRatio !== defaultValues.repeatRebateRatio) {
      updates.push({
        key: 'affiliate_setting.repeat_rebate_ratio',
        value: String(values.repeatRebateRatio),
      })
    }

    if (values.auditMode !== defaultValues.auditMode) {
      updates.push({
        key: 'affiliate_setting.audit_mode',
        value: values.auditMode,
      })
    }

    if (
      values.autoAuditDelayMinutes !== defaultValues.autoAuditDelayMinutes
    ) {
      updates.push({
        key: 'affiliate_setting.auto_audit_delay_minutes',
        value: String(values.autoAuditDelayMinutes),
      })
    }

    if (updates.length === 0) {
      toast.info(t('No changes to save'))
      return
    }

    for (const update of updates) {
      await updateOption.mutateAsync(update)
    }

    form.reset(values)
  }

  return (
    <SettingsSection title={t('Referral Rebate Settings')}>
      <Form {...form}>
        <SettingsForm onSubmit={form.handleSubmit(onSubmit)} autoComplete='off'>
          <SettingsPageFormActions
            onSave={form.handleSubmit(onSubmit)}
            isSaving={updateOption.isPending || isSubmitting}
            isSaveDisabled={!isDirty}
            saveLabel='Save referral rebate settings'
          />
          <FormField
            control={form.control}
            name='enabled'
            render={({ field }) => (
              <SettingsSwitchItem>
                <SettingsSwitchContent>
                  <FormLabel>{t('Enable referral rebate')}</FormLabel>
                  <FormDescription>
                    {t(
                      'Reward inviters with a percentage of quota when invited users top up.'
                    )}
                  </FormDescription>
                </SettingsSwitchContent>
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={updateOption.isPending || isSubmitting}
                  />
                </FormControl>
              </SettingsSwitchItem>
            )}
          />

          {enabled && (
            <>
              <div className='grid gap-6 sm:grid-cols-2'>
                <FormField
                  control={form.control}
                  name='firstRebateRatio'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('First top-up rebate ratio (%)')}</FormLabel>
                      <FormControl>
                        <Input
                          type='number'
                          min={0}
                          max={100}
                          step='any'
                          placeholder='10'
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>
                        {t(
                          "Rebate percentage for an invited user's first top-up. 10 means 10%."
                        )}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='repeatRebateRatio'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {t('Subsequent top-up rebate ratio (%)')}
                      </FormLabel>
                      <FormControl>
                        <Input
                          type='number'
                          min={0}
                          max={100}
                          step='any'
                          placeholder='5'
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>
                        {t(
                          'Rebate percentage for subsequent top-ups. Set 0 to disable.'
                        )}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className='grid gap-6 sm:grid-cols-2'>
                <FormField
                  control={form.control}
                  name='auditMode'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Audit mode')}</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue>
                              {field.value === 'auto'
                                ? t('Auto approve')
                                : t('Manual review')}
                            </SelectValue>
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent alignItemWithTrigger={false}>
                          <SelectItem value='manual'>
                            {t('Manual review')}
                          </SelectItem>
                          <SelectItem value='auto'>
                            {t('Auto approve')}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        {t(
                          'Manual: admin reviews each rebate. Auto: rebates are approved automatically after the delay below.'
                        )}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {auditMode === 'auto' && (
                  <FormField
                    control={form.control}
                    name='autoAuditDelayMinutes'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          {t('Auto approve delay (minutes)')}
                        </FormLabel>
                        <FormControl>
                          <Input
                            type='number'
                            min={0}
                            placeholder='0'
                            {...field}
                          />
                        </FormControl>
                        <FormDescription>
                          {t(
                            'Pending rebates are approved automatically after this many minutes. 0 approves immediately.'
                          )}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </div>
            </>
          )}
        </SettingsForm>
      </Form>
    </SettingsSection>
  )
}
