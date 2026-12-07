'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from '@/lib/toast';
import { createPulseClient } from '@/lib/novus-pulse-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { MailCheck } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setIsLoading(true);
    try {
      await createPulseClient().requestPasswordReset({
        email: email.trim(),
        appUrl:
          typeof window !== 'undefined' ? window.location.origin : undefined,
      });
      setSent(true);
    } catch {
      // The API is deliberately non-committal; still show the same screen.
      setSent(true);
    } finally {
      setIsLoading(false);
    }
  };

  if (sent) {
    return (
      <Card>
        <CardHeader>
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-brand/10">
            <MailCheck className="h-5 w-5 text-brand" />
          </div>
          <CardTitle className="text-2xl">Check your email</CardTitle>
          <CardDescription>
            If an account exists for <span className="text-white">{email}</span>,
            a password reset link is on its way. The link is valid for one hour.
          </CardDescription>
        </CardHeader>
        <CardFooter className="border-t border-border pt-4">
          <Link href="/login" className="text-sm text-brand hover:underline">
            Back to log in
          </Link>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Forgot password</CardTitle>
        <CardDescription>
          Enter your account email and we&apos;ll send you a link to set a new
          password.
        </CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit}>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <Button type="submit" className="w-full" isLoading={isLoading}>
            Send reset link
          </Button>
        </CardContent>
      </form>
      <CardFooter className="border-t border-border pt-4">
        <Link href="/login" className="text-sm text-brand hover:underline">
          Back to log in
        </Link>
      </CardFooter>
    </Card>
  );
}
