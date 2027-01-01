# Demo video

[demo.mp4](demo.mp4) is a silent recording of the running system, with captions in Arabic and English. `scripts/record-demo.mjs` makes it again after a change. Suppliers, ordering system and sheet are simulated in it. The invoices in it are read by rules and OCR, without AI.

To present the project yourself, record your screen with your own voice. Ninety seconds is enough.

## Prepare

1. Start from empty data: `docker compose down -v`, then `docker compose up -d`.
2. Open http://localhost:8501 on a narrow left side and Mizan, signed in as `tarek`, on the right, at 1920 × 1080.
3. Close notifications, and keep `.env` and the password off the screen.

## Script

| Time | On screen | English | Arabic |
| --- | --- | --- | --- |
| 0:00 | Empty list | Mizan checks every invoice before it is paid. | ميزان بيراجع كل فاتورة قبل ما تتدفع. |
| 0:08 | Send the first two | These fit, so nobody has to touch them. | دول مظبوطين، فمحدش محتاج يلمسهم. |
| 0:20 | Send the third, open it | This price is higher than agreed. Red shows me where, on the paper itself. | السعر هنا أعلى من المتفق عليه. والأحمر بيوريني مكانه على الورقة. |
| 0:33 | Point at an amount | Every number comes from a place on the page. AI can point, but never writes one. | كل رقم جاي من مكان في الورقة. الذكاء الاصطناعي بيشاور، بس مابيكتبش أرقام. |
| 0:43 | Open the letter, send it | The letter to the supplier is ready. I only read it. | الرسالة للمورد جاهزة، أنا بقراها بس. |
| 0:53 | Send the corrected invoice | The correction arrives, and passes. | التصحيح وصل، والفاتورة عدّت. |
| 1:00 | Send the eighth, open it | The bank account has changed. Only a manager can accept that, after a call. | الحساب البنكي اتغير. المدير بس يقدر يقبل ده، وبعد مكالمة. |
| 1:13 | Send the scan and the duplicate | It reads scanned pages, and notices an invoice that came twice. | بيقرا الورق المتصور، وبيلاحظ الفاتورة اللي جت مرتين. |
| 1:23 | Weekly report | And once a week, the whole picture. | وكل أسبوع، الصورة كاملة. |

Say that the company is invented and the services are simulated. Don't mention savings as if they had been measured.
