import { useLocalSearchParams } from 'expo-router';

import type { CategoryId } from '@/domain/models/budget';
import { AppDataGate } from '@/features/app-shell/AppDataGate';
import { CategoryDetailScreen } from '@/features/categories/CategoryDetailScreen';

export default function CategoryRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AppDataGate>
      <CategoryDetailScreen categoryId={String(id) as CategoryId} />
    </AppDataGate>
  );
}
