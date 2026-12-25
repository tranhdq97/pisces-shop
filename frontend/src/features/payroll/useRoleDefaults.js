import { useQuery } from '@tanstack/react-query'
import { getPayrollRoleDefaults } from '../../api/payroll'

export const useRoleDefaults = () =>
  useQuery({ queryKey: ['payroll-role-defaults'], queryFn: getPayrollRoleDefaults })
