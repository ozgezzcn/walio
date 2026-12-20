import Constants from 'expo-constants';
import { router } from 'expo-router';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import Download from 'lucide-react-native/icons/download';
import FileSpreadsheet from 'lucide-react-native/icons/file-spreadsheet';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Trash2 from 'lucide-react-native/icons/trash';
import Upload from 'lucide-react-native/icons/upload';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { localDayFromDate, toLocalDate } from '@/domain/calculations/calendar';
import { CURRENCIES } from '@/domain/models/money';
import { localizeCategoryName } from '@/i18n';
import { MAX_BACKUP_BYTES, type Backup, type BackupPreview } from '@/data/repositories/backupRepository';
import { DataError } from '@/data/repositories/errors';
import { useMoneyFormat } from '@/hooks/useMoneyFormat';
import { useAppStore } from '@/store/appStore';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { IconButton } from '@/ui/components/IconButton';
import { Switch } from '@/ui/components/Switch';
import { TextField } from '@/ui/components/TextField';
import { ConfirmationDialog } from '@/ui/feedback/ConfirmationDialog';
import { Snackbar } from '@/ui/feedback/Snackbar';
import { BrandMark } from '@/ui/components/BrandMark';
import { Segmented } from '@/ui/components/Segmented';
import { Text } from '@/ui/typography/Text';
import { EXPORT_FILE_PREFIX, pickTextFile, shareTextFile } from '@/utils/fileTransfer';
import { USER_NAME_MAX_LENGTH } from '@/domain/calculations/validation';

import { InstallSheet } from '@/features/pwa/InstallSheet';
import { WebAppSection } from '@/features/pwa/WebAppSection';

import { ActionRow, InfoRow, Section } from './SettingsRows';

const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';
/** The backup size limit as shown to the user (10 MB). */
const MAX_BACKUP_MB = MAX_BACKUP_BYTES / (1024 * 1024);

/** A backup over the shared size limit: refused on export (DataError) or when picked (file check). */
function isTooLarge(error: unknown): boolean {
  if (error instanceof DataError) return error.detail?.reason === 'too-large';
  return error instanceof Error && error.message === 'file-too-large';
}

type Pending = { backup: Backup; preview: BackupPreview } | null;

/**
 * Settings. Preferences apply immediately; backup/CSV only create a file the user
 * shares themselves; restore shows a preview and replaces data in one transaction; reset needs
 * two confirmations and returns to onboarding. No financial data is ever logged.
 */
export function SettingsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation();
  const settings = useAppStore((s) => s.settings);
  const updateSetting = useAppStore((s) => s.updateSetting);
  const createBackup = useAppStore((s) => s.createBackup);
  const exportCsv = useAppStore((s) => s.exportCsv);
  const inspectBackup = useAppStore((s) => s.inspectBackup);
  const restoreFromBackup = useAppStore((s) => s.restoreFromBackup);
  const resetEverything = useAppStore((s) => s.resetEverything);
  const format = useMoneyFormat(settings?.currency ?? 'TRY');
  const language = i18n.language === 'en' ? 'en' : 'tr';
  const locale = language === 'en' ? 'en-US' : 'tr-TR';
  const [name, setName] = useState(settings?.userName ?? '');
  const [snack, setSnack] = useState<{ id: number; message: string } | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [resetStep, setResetStep] = useState<0 | 1 | 2>(0);
  const [busy, setBusy] = useState(false);
  // State alone lets two taps in the same frame both pass; the ref is the real in-flight lock.
  const inFlight = useRef(false);

  if (!settings) return null;
  const notify = (message: string) => setSnack((s) => ({ id: (s?.id ?? 0) + 1, message }));
  const stamp = toLocalDate(localDayFromDate(new Date()));

  const run = async (work: () => Promise<void>, failure: string) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await work();
    } catch {
      notify(failure);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const onBackup = () =>
    run(async () => {
      let text: string;
      try {
        text = await createBackup(APP_VERSION);
      } catch (e) {
        if (!isTooLarge(e)) throw e;
        notify(t('settings.backupTooLarge', { size: MAX_BACKUP_MB }));
        return;
      }
      await shareTextFile(`${EXPORT_FILE_PREFIX}backup-${stamp}.json`, text, 'application/json');
      notify(t('settings.exported'));
    }, t('settings.exportFailed'));

  const onCsv = () =>
    run(async () => {
      const header = [
        t('settings.csv.date'),
        t('settings.csv.category'),
        t('settings.csv.amount'),
        t('settings.csv.currency'),
        t('settings.csv.note'),
      ];
      // BOM so spreadsheet apps read the Turkish characters as UTF-8; separators follow the
      // language's spreadsheet convention (Turkish Excel: ';' between cells, decimal comma).
      const tr = language === 'tr';
      const body = await exportCsv({
        header,
        exponent: format.exponent,
        delimiter: tr ? ';' : ',',
        decimalSeparator: tr ? ',' : '.',
        categoryName: (stored) => localizeCategoryName(stored, language),
      });
      await shareTextFile(`${EXPORT_FILE_PREFIX}expenses-${stamp}.csv`, `﻿${body}`, 'text/csv');
      notify(t('settings.exported'));
    }, t('settings.exportFailed'));

  const onPickRestore = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const text = await pickTextFile(MAX_BACKUP_BYTES);
      if (text === null) return;
      setPending(inspectBackup(text));
    } catch (e) {
      const reason = e instanceof DataError ? e.detail?.reason : undefined;
      if (isTooLarge(e)) notify(t('settings.restoreTooLarge', { size: MAX_BACKUP_MB }));
      else notify(reason === 'newer' ? t('settings.restoreNewer') : t('settings.restoreInvalid'));
    } finally {
      inFlight.current = false;
    }
  };

  const onConfirmRestore = () =>
    run(async () => {
      if (!pending) return;
      await restoreFromBackup(pending.backup);
      setPending(null);
      setName(useAppStore.getState().settings?.userName ?? '');
      notify(t('settings.restored'));
    }, t('settings.restoreFailed'));

  const onConfirmReset = () =>
    run(async () => {
      await resetEverything();
      setResetStep(0);
      router.replace('/');
    }, t('errors.generic'));

  /** Settings writes are quick; a failure is reported instead of silently showing the old value. */
  const saveSetting: typeof updateSetting = (key, value) =>
    updateSetting(key, value).catch(() => notify(t('errors.generic')));

  const saveName = () => {
    const trimmed = name.trim();
    if (trimmed !== (settings.userName ?? '')) saveSetting('userName', trimmed.length > 0 ? trimmed : null);
  };

  const dateLabel = pending
    ? new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(pending.preview.exportedAt))
    : '';

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]} testID="settings-screen">
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing['3xl'] },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <IconButton
            icon={ChevronLeft}
            accessibilityLabel={t('common.back')}
            onPress={() => router.back()}
            testID="settings-back"
          />
          <Text variant="title" accessibilityRole="header">
            {t('settings.title')}
          </Text>
        </View>

        <Section title={t('settings.profile')}>
          <TextField
            label={`${t('settings.name')} · ${t('common.optional')}`}
            value={name}
            onChangeText={setName}
            onBlur={saveName}
            onSubmitEditing={saveName}
            maxLength={USER_NAME_MAX_LENGTH}
            returnKeyType="done"
            testID="settings-name"
          />
        </Section>

        <Section title={t('settings.appearance')}>
          <Text variant="label" color="textSecondary">
            {t('settings.theme')}
          </Text>
          <Segmented
            options={(['system', 'light', 'dark'] as const).map((v) => ({
              value: v,
              label: t(`settings.themes.${v}`),
            }))}
            value={settings.themePreference}
            onChange={(v) => saveSetting('themePreference', v)}
            testID="theme"
          />
          <Text variant="label" color="textSecondary">
            {t('settings.reducedMotion')}
          </Text>
          <Segmented
            options={(['system', 'on', 'off'] as const).map((v) => ({
              value: v,
              label: t(`settings.motion.${v}`),
            }))}
            value={settings.reducedMotion}
            onChange={(v) => saveSetting('reducedMotion', v)}
            testID="motion"
          />
          <Switch
            label={t('settings.haptics')}
            description={t('settings.hapticsBody')}
            value={settings.hapticsEnabled}
            onValueChange={(v) => saveSetting('hapticsEnabled', v)}
            testID="settings-haptics"
          />
        </Section>

        <Section title={t('settings.region')}>
          <Text variant="label" color="textSecondary">
            {t('settings.language')}
          </Text>
          <Segmented
            options={(['system', 'tr', 'en'] as const).map((v) => ({
              value: v,
              label: t(`settings.languages.${v}`),
            }))}
            value={settings.language}
            onChange={(v) => saveSetting('language', v)}
            testID="language"
          />
          <InfoRow
            label={t('settings.currency')}
            value={`${CURRENCIES[settings.currency].symbol} ${settings.currency}`}
            hint={t('settings.currencyLocked')}
            testID="settings-currency"
          />
        </Section>

        <Section title={t('settings.data')}>
          <View style={[styles.warning, { backgroundColor: theme.colors.warningSoft }]}>
            <ShieldCheck size={iconSize.md} color={theme.colors.warning} strokeWidth={iconStrokeWidth} />
            <Text variant="caption" color="textPrimary" style={styles.flex}>
              {t('settings.backupWarning')}
            </Text>
          </View>
          <ActionRow
            icon={FileSpreadsheet}
            label={t('settings.exportCsv')}
            caption={t('settings.exportCsvHint')}
            onPress={() => void onCsv()}
            disabled={busy}
            testID="settings-csv"
          />
          <ActionRow
            icon={Download}
            label={t('settings.exportJson')}
            caption={t('settings.exportJsonHint')}
            onPress={() => void onBackup()}
            disabled={busy}
            testID="settings-backup"
          />
          <ActionRow
            icon={Upload}
            label={t('settings.restore')}
            caption={t('settings.restoreHint')}
            onPress={() => void onPickRestore()}
            disabled={busy}
            testID="settings-restore"
          />
          <ActionRow
            icon={Trash2}
            label={t('settings.reset')}
            caption={t('settings.resetHint')}
            onPress={() => setResetStep(1)}
            danger
            testID="settings-reset"
          />
        </Section>

        <WebAppSection />

        <Section title={t('settings.about')}>
          <View style={styles.brand}>
            <BrandMark size={touchTarget} />
            <View style={styles.flex}>
              <Text variant="headline" accessibilityLabel={t('app.name')}>
                {t('app.wordmark')}
              </Text>
              <Text variant="caption" color="textSecondary" testID="settings-tagline">
                {t('app.tagline')}
              </Text>
              <Text variant="caption" color="textMuted" testID="settings-version">
                {t('settings.versionValue', { version: APP_VERSION })}
              </Text>
            </View>
          </View>
          <Text variant="body" color="textSecondary" testID="settings-privacy">
            {t('settings.privacyBody')}
          </Text>
        </Section>
      </ScrollView>

      {snack ? (
        <Snackbar
          id={snack.id}
          message={snack.message}
          onDismiss={() => setSnack(null)}
          bottomOffset={insets.bottom + spacing.lg}
        />
      ) : null}

      <InstallSheet />
      <ConfirmationDialog
        visible={pending !== null}
        title={t('settings.restoreTitle')}
        body={
          pending
            ? t('settings.restoreBody', {
                date: dateLabel,
                categories: pending.preview.categories,
                months: pending.preview.months,
                expenses: pending.preview.expenses,
              })
            : ''
        }
        confirmLabel={t('settings.restoreConfirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => void onConfirmRestore()}
        onCancel={() => setPending(null)}
        destructive
        loading={busy}
        testID="restore-dialog"
      />
      <ConfirmationDialog
        visible={resetStep === 1}
        title={t('settings.resetTitle')}
        body={t('settings.resetBody')}
        confirmLabel={t('settings.resetConfirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => setResetStep(2)}
        onCancel={() => setResetStep(0)}
        destructive
        testID="reset-dialog"
      />
      <ConfirmationDialog
        visible={resetStep === 2}
        title={t('settings.resetFinalTitle')}
        body={t('settings.resetFinalBody')}
        confirmLabel={t('settings.resetFinalConfirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => void onConfirmReset()}
        onCancel={() => setResetStep(0)}
        destructive
        loading={busy}
        testID="reset-final-dialog"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  root: { flex: 1 },
  content: { paddingHorizontal: spacing.lg, gap: spacing.xl },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  warning: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    alignItems: 'flex-start',
  },
});
