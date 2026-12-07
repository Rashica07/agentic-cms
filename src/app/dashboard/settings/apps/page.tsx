'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Blocks } from 'lucide-react';

export default function AppsSettingsPage() {
  return (
    <div className="space-y-6 pb-10 anim-fade-in">
      <Card className="bg-surface border-border shadow-sm">
        <CardHeader className="pb-4 border-b border-border/50 text-center py-10">
          <div className="mx-auto bg-surface-2 w-16 h-16 rounded-2xl flex items-center justify-center mb-4">
            <Blocks className="h-8 w-8 text-foreground" />
          </div>
          <CardTitle className="text-xl font-semibold">Apps and integrations</CardTitle>
          <CardDescription className="text-neutral-400 mt-2 max-w-sm mx-auto">
            You have no integrations connected yet. Webhooks and API keys — available now under
            Settings — cover most automation needs while the app directory grows.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
