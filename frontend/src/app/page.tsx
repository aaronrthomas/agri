'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Loader2 } from 'lucide-react';

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
    } else if (user.role === 'owner' || user.role === 'manager') {
      router.replace('/dashboard');
    } else if (user.role === 'staff') {
      router.replace('/farmers');
    } else {
      router.replace('/bookings');
    }
  }, [user, loading, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f5f7f5]">
      <Loader2 className="w-7 h-7 animate-spin text-emerald-700" />
    </div>
  );
}
