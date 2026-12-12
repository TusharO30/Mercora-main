import { Compass } from 'lucide-react';
import EmptyState from '@/components/ui/EmptyState';
export default function NotFound() {
  return <EmptyState icon={Compass} title="We couldn't find that page" body="The link may be broken, or the product may no longer be available." action={{ href: '/products', label: 'Browse products' }} />;
}
