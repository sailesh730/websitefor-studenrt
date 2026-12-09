import { createFileRoute } from '@tanstack/react-router';
import { AuthForm } from '../components/study/auth-form';
import { pageHead } from '../lib/study-config';
export const Route = createFileRoute('/reset-password')({ head:()=>pageHead('Reset password','Your personal study workspace awaits.'), component:()=> <AuthForm kind="reset"/> });
