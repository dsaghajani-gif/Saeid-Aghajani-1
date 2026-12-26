# حساب‌یار — برنامه مدیریت مالی شخصی برای آیفون

این پروژه یک وب‌اپلیکیشن نصب‌شدنی (PWA) با React و Supabase است. روی آیفون از Safari باز می‌شود و با گزینه **Add to Home Screen** مانند اپلیکیشن اجرا خواهد شد.

## امکانات نسخه اولیه

- ورود امن با ایمیل و رمز عبور Supabase Auth
- ثبت، ویرایش و حذف درآمد، هزینه و انتقال بین حساب‌ها
- حساب بانکی، پول نقد و طلا با موجودی اولیه
- محاسبه موجودی حساب‌ها در دیتابیس با trigger؛ حذف یا ویرایش تراکنش موجودی را اصلاح می‌کند
- ثبت طلا با گرم و سوت (هر گرم = ۱۰۰۰ سوت) و محاسبه ارزش تقریبی با قیمت هر گرم
- ثبت دارایی‌های غیرنقدی مانند ملک، زمین، خودرو و ارزش‌گذاری آن‌ها
- گزارش روزانه، هفتگی شنبه تا جمعه، ماهانه و سالانه بر مبنای تاریخ شمسی
- رابط فارسی، راست‌چین، واکنش‌گرا و مناسب صفحه آیفون
- همگام‌سازی آنلاین از طریق Supabase Realtime

> این بسته یک نسخه شروع قابل توسعه است. قبل از استفاده با مبالغ واقعی، آن را با داده‌های آزمایشی بررسی کن و از دیتابیس نسخه پشتیبان بگیر.

## مرحله ۱ — ساخت پروژه Supabase

1. وارد [Supabase](https://supabase.com) شو و یک پروژه جدید و جدا از پروژه قبلی بساز؛ فعلاً پروژه قبلی یا جدول‌هایش را تغییر نده.
2. یک رمز قوی برای دیتابیس انتخاب و در جای امن نگهداری کن.
3. از منوی **SQL Editor** یک Query جدید باز کن.
4. محتوای فایل `supabase/schema.sql` را کامل کپی و اجرا کن.
5. از **Project Settings → API** مقدار Project URL و کلید عمومی `anon` یا `publishable` را بردار.
6. از **Authentication → Users** یک کاربر با ایمیل خودت بساز. ثبت‌نام عمومی لازم نیست.
7. برای همگام‌سازی زنده، در **Database → Publications**، جدول‌های `accounts`، `transactions` و `assets` را به publication با نام `supabase_realtime` اضافه کن (اگر از قبل اضافه نشده‌اند).

## مرحله ۲ — اجرای برنامه روی کامپیوتر

1. Node.js نسخه 20 یا جدیدتر را از [nodejs.org](https://nodejs.org) نصب کن.
2. فایل ZIP را از حالت فشرده خارج کن.
3. داخل پوشه پروژه، یک فایل جدید به نام `.env.local` بساز (کنار package.json).
4. این دو خط را داخلش قرار بده و مقادیر واقعی پروژه خودت را جایگزین کن:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
```

5. ترمینال را در پوشه پروژه باز کن و اجرا کن:

```bash
npm install
npm run dev
```

6. آدرسی که Vite نشان می‌دهد را در مرورگر باز کن. با ایمیل و رمزی که در Supabase ساختی وارد شو.

## مرحله ۳ — انتشار رایگان با GitHub Pages

1. در GitHub یک repository جدید و خالی بساز (مثلاً `hesabyar-pwa`). بهتر است repository جدید باشد تا کد برنامه قبلی دست‌نخورده بماند.
2. برای اینکه پوشه مخفی `.github` هم حتماً آپلود شود، ساده‌ترین راه نصب GitHub Desktop است: از **File → Add Local Repository** پوشه پروژه را انتخاب کن؛ اگر پیام داد Git repository نیست، گزینه ساخت repository را انتخاب کن؛ سپس **Publish repository** را بزن و آن را در صورت تمایل Private نگه دار.
   - راه جایگزین با ترمینال، در پوشه پروژه: `git init`، سپس `git add .`، سپس `git commit -m "Initial Hesabyar app"`، سپس `git branch -M main`، بعد `git remote add origin https://github.com/USERNAME/hesabyar-pwa.git` و در پایان `git push -u origin main`.
3. در GitHub وارد **Settings → Secrets and variables → Actions** شو و دو Repository Secret بساز:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. در **Settings → Pages**، بخش Build and deployment را روی **GitHub Actions** قرار بده.
5. به تب **Actions** برو و اجرای workflow با نام Deploy حساب‌یار را بررسی کن. پس از موفقیت، GitHub آدرس سایت را در Settings → Pages نشان می‌دهد.

## مرحله ۴ — نصب روی آیفون

1. آدرس سایت منتشرشده را با **Safari** در آیفون باز کن.
2. دکمه Share (مربع با فلش رو به بالا) را بزن.
3. گزینه **Add to Home Screen** را انتخاب کن.
4. نام «حساب‌یار» را تأیید و Add را بزن.
5. از این پس آیکون حساب‌یار روی صفحه اصلی آیفون قرار می‌گیرد.

## نکات امنیتی مهم

- کلید `service_role` را هرگز در کد فرانت‌اند، فایل `.env.local` قابل انتشار یا GitHub قرار نده.
- کلید عمومی anon/publishable برای اپلیکیشن مرورگر طراحی شده و امنیت داده‌ها با Row Level Security و سیاست‌های `auth.uid()` اعمال می‌شود.
- فایل `.env.local` را commit نکن؛ در `.gitignore` قرار دارد.
- اگر برنامه قبلی در Supabase اطلاعات دارد، هیچ‌یک از SQLهای این پروژه را روی دیتابیس اصلی اجرا نکن؛ ابتدا در پروژه جداگانه تست کن.
- برای استفاده مالی جدی، بکاپ منظم Supabase و تست سناریوهای انتقال، ویرایش و حذف تراکنش ضروری است.

## ساختار پوشه‌ها

- `src/App.tsx` رابط برنامه و فرم‌ها
- `src/lib/date.ts` تبدیل تاریخ شمسی و بازه هفته شنبه تا جمعه
- `src/lib/supabase.ts` اتصال Supabase
- `supabase/schema.sql` جداول، سیاست‌های امنیتی و محاسبه موجودی‌ها
- `.github/workflows/deploy.yml` انتشار خودکار روی GitHub Pages
- `vite.config.ts` تنظیمات PWA
