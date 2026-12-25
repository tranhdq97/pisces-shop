import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useT } from '../i18n'
import IconButton from './IconButton'
import Input from './Input'

export default function PasswordInput(props) {
  const { t } = useT()
  const [visible, setVisible] = useState(false)
  return (
    <Input
      {...props}
      type={visible ? 'text' : 'password'}
      endAdornment={(
        <IconButton
          icon={visible ? EyeOff : Eye} size={18}
          label={t(visible ? 'login.hide_password' : 'login.show_password')}
          onClick={() => setVisible(!visible)}
        />
      )}
    />
  )
}
