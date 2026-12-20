# Walio — Store preparation (local draft)

Status: **draft, nothing submitted.** Everything below describes the app as it exists today
(version 0.1.0, Expo SDK 58). Character limits are the commonly documented ones — re-check them in
App Store Connect / Play Console when filling in the listing.

> **Pending check — name conflict.** Another digital-wallet product called "Walio" is known to
> exist. Store-name availability and trademark clearance are **not verified**; check both stores
> and a trademark search before reserving the name. The brand was not changed.

## 1. Names, subtitles, slogans

| | Turkish | English |
|---|---|---|
| App name (≤ 30) | Walio – Bütçe ve Harcama | Walio – Budget & Spending |
| iOS subtitle (≤ 30) | Aylık bütçen, her gün net | Your monthly budget, clear |
| Play short description (≤ 80) | Aylık limitini belirle, harcamanı saniyeler içinde kaydet, kalanı her an gör. | Set a monthly limit, log spending in seconds, always see what is left. |
| Slogan | Paranın ritmi sende. | Your money, in sync. |

## 2. Full description

**Türkçe**

Walio, aylık harcama limitini belirleyip onu kategorilere bölmeni ve her an ne kadar paran
kaldığını görmeni sağlayan sade bir bütçe uygulamasıdır.

- Aylık limit ve kategori bütçeleri; dağıtılmamış tutar her zaman görünür.
- Harcamayı birkaç saniyede ekle: tutar, kategori, isteğe bağlı not ve tarih.
- Özet ekranında bu ay kalan tutar, bugün harcayabileceğin miktar ve dikkat isteyen kategoriler.
- Analiz: bu ay, geçen ay ve son 3 ay; günlük/haftalık harcama grafiği, kategori dağılımı,
  önceki dönemle karşılaştırma ve ay sonu tahmini.
- Geçmiş: not araması, kategori ve tarih aralığı filtreleri.
- Silinen harcamayı geri al; kullanılan kategoriler silinmez, arşivlenir.
- Aurora (açık) ve Midnight (koyu) temalar, Türkçe ve İngilizce, azaltılmış hareket desteği.
- Hesap yok, sunucu yok: tüm veriler yalnızca cihazında saklanır ve internetsiz çalışır.
- JSON yedek alma/geri yükleme ve CSV dışa aktarma.

**English**

Walio is a simple budget app: set a monthly spending limit, split it into categories and always
see what is left.

- Monthly limit and category budgets; the unallocated amount is always visible.
- Add an expense in seconds: amount, category, optional note and date.
- The summary shows what is left this month, what you can spend today and which categories need
  attention.
- Analysis: this month, last month and the last three months, with a daily/weekly spending chart,
  category split, comparison with the previous period and a month-end estimate.
- History with note search, category and date-range filters.
- Undo a deleted expense; used categories are archived, never deleted.
- Aurora (light) and Midnight (dark) themes, Turkish and English, reduced-motion support.
- No account, no server: all data stays on your device and works offline.
- JSON backup/restore and CSV export.

## 3. Keywords (ASO suggestions)

- iOS keyword field (≤ 100, comma-separated, no spaces) — TR:
  `bütçe,harcama,gider,takip,aylık,para,birikim,kategori,hesap,limit,cüzdan,offline`
- EN: `budget,expense,tracker,spending,monthly,money,category,limit,offline,personal,finance`
- Play: use the same terms naturally in the full description (no keyword field).

## 4. Category

Primary: **Finance** (both stores). Secondary (iOS, optional): Productivity.

## 5. Screenshot order and captions

Source: real app captures from the Playwright suite (`npm run test:e2e`, iPhone 13 size, both
themes). Store screenshots must be produced at the store's required device sizes from a native
build; web captures are only layout references.

1. Dashboard — "Bu ay ne kadar kaldığını tek bakışta gör" / "See what is left this month at a glance"
2. Add expense sheet — "Harcamayı saniyeler içinde ekle" / "Log an expense in seconds"
3. Budget tab — "Limitini kategorilere böl" / "Split your limit into categories"
4. Analysis — "Harcama ritmini ve ay sonu tahminini gör" / "See your spending rhythm and month-end estimate"
5. History with filters — "Her harcamayı bul" / "Find any expense"
6. Midnight theme dashboard — "Açık ve koyu tema" / "Light and dark themes"
7. Settings / backup — "Verilerin cihazında, yedeği sende" / "Your data stays on your device"

## 6. Privacy policy (draft)

> **Walio Privacy Policy** — last updated: _(date of publication)_
>
> Walio does not collect, transmit or sell any personal data. The app has no account, no server
> and no analytics, advertising or crash-reporting SDKs.
>
> Everything you enter (your optional name, budgets, categories, expenses and notes) is stored only
> in a local database on your device. It is removed when you uninstall the app or use
> "Reset all data" in Settings.
>
> Backups (JSON) and exports (CSV) are created only when you request them and are handed to your
> device's share sheet; where they go next is your choice. Restoring reads a file you pick.
>
> The app does not ask for access to location, contacts, photos, camera or notifications.
>
> **Web version.** In a browser, Walio stores the same data only in that browser's storage on your
> device. Clearing the browser's site data deletes it, and an app added to the Home Screen may keep
> data separate from the browser tab; keep JSON backups. Loading the web app downloads its files
> from our hosting provider _(name, e.g. Cloudflare)_, which, like any web host, may log standard
> access data such as IP address, browser type and time of request. Your budget data is never part
> of these requests, and Walio uses no cookies, analytics or third-party content.
>
> Contact: _(developer e-mail to be added before publication)_

## 7. Privacy declarations (draft, based on actual behaviour)

- **App Store privacy label:** "Data Not Collected". No tracking.
- **Google Play data safety:** no data collected, no data shared; data is not transmitted off
  the device. User-initiated export through the system share sheet is not collection by the app —
  confirm wording in the Play Console form.
- Encryption: the app uses no custom encryption (export compliance: standard exemption) — confirm
  in App Store Connect.

## 8. Offline and export behaviour (listing facts)

- Works fully offline; no feature needs the network.
- JSON backup contains all budgets, categories, expenses and settings, and is validated on
  restore: broken, foreign or newer-version files are refused and existing data is left unchanged.
- CSV export lists expenses (date, category, amount, currency, note) with spreadsheet-formula injection
  guarded.

## 9. Native icon and splash — separate task (needs a native build)

Assets exist (`assets/images/icon.png`, adaptive icon layers, `splash-icon*.png`) and the config
points to them, but Expo Go always shows its own icon and splash. Launcher icon, adaptive/
monochrome icon, and light/dark splash are **not verified** and require a development or
production build on a device.

## 10. Remaining production-build requirements

- Final bundle identifier / package name decision (currently `com.paymobile.app`, kept on purpose
  until then, D-065; changing it after the first upload means a new store app) and Apple / Google developer accounts.
- A native build (EAS Build or local Xcode / Android Studio) — none has been made.
- Signing: Apple certificates/profiles, Android upload key.
- Version and build numbers (`version`, `ios.buildNumber`, `android.versionCode`).
- Hosted privacy policy URL and support URL/e-mail.
- Store screenshots at required sizes from the native build.
- Physical-device test pass (iOS and Android: install, launcher icon, splash, haptics, frame rate,
  VoiceOver / TalkBack, backup share sheet).

## 11. Before publishing

1. Resolve the "Walio" name/trademark check.
2. Physical iPhone and Android test pass, including icon, splash, haptics and 60 FPS.
3. Native build, then internal testing (TestFlight / Play internal track).
4. Publish the privacy policy; fill privacy label and data safety forms.
5. Final screenshots and listing texts in both languages.
