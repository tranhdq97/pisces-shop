import Checkbox from '../../components/Checkbox'
import { useT } from '../../i18n'
import { groupPermissions } from './permissions'

export default function PermissionEditor({ available, selected, onChange }) {
  const { t } = useT()
  return (
    <div className="space-y-5">
      {groupPermissions(available).map(([group, permissions]) => (
        <fieldset key={group}>
          <legend className="text-xs font-semibold uppercase tracking-wide text-muted">{t(`perm.group_${group}`)}</legend>
          {group === 'payment' && <p className="mt-1 text-xs text-muted">{t('perm.group_payment_hint')}</p>}
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            {permissions.map((p) => {
              const key = `perm.${p.replace('.', '_')}`
              const label = t(key)
              return (
                <Checkbox
                  key={p}
                  label={label === key ? p : label}
                  checked={selected.includes(p)}
                  onChange={(on) => onChange(on ? [...selected, p] : selected.filter((x) => x !== p))}
                />
              )
            })}
          </div>
        </fieldset>
      ))}
    </div>
  )
}
