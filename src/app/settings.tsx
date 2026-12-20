import { AppDataGate } from '@/features/app-shell/AppDataGate';
import { SettingsScreen } from '@/features/settings/SettingsScreen';

export default function SettingsRoute() {
  return (
    <AppDataGate>
      <SettingsScreen />
    </AppDataGate>
  );
}
