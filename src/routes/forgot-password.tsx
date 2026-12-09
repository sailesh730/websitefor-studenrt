import { createFileRoute } from '@tanstack/react-router';
import { AuthForm } from '../components/study/auth-form';
import { pageHead } from '../lib/study-config';
export const Route = createFileRoute('/forgot-password')({ head:()=>pageHead('Password recovery','Your personal study workspace awaits.'), component:()=> <AuthForm kind="forgot"/> });
