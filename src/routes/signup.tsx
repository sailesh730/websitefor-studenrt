import { createFileRoute } from '@tanstack/react-router';
import { AuthForm } from '../components/study/auth-form';
import { pageHead } from '../lib/study-config';
export const Route = createFileRoute('/signup')({ head:()=>pageHead('Create an account','Your personal study workspace awaits.'), component:()=> <AuthForm kind="signup"/> });
