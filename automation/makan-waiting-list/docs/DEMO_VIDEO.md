# Demo video

[demo.mp4](demo.mp4) is a silent recording of the running system, with captions in Arabic and English. `scripts/record-demo.mjs` makes it again after a change.

To present the project yourself, record your screen with your own voice. Ninety seconds is enough.

## Prepare

1. Start from empty data: `docker compose down -v`, then `docker compose up -d`.
2. Put the reception desk on two thirds of the screen and the phones beside it, at 1920 × 1080.
3. Sign in before you record. Close notifications, and keep `.env` off the screen.

## Script

| Time | On screen | English | Arabic |
| --- | --- | --- | --- |
| 0:00 | Both pages | A patient cancels this morning. Twenty others are waiting. Who has time to call them? | مريض اعتذر الصبح، وعشرين غيره مستنيين. مين عنده وقت يتصل بيهم؟ |
| 0:10 | Cancel سلمى وهبة at 12:30 | I built a system that does it. The slot is offered to three people it suits. | بنيت نظام بيعمل ده. المعاد اتعرض على 3 يناسبهم. |
| 0:25 | Point at the names | Urgent first, then the longest wait. The reason is beside each name. | المستعجل الأول وبعده الأقدم، والسبب جنب كل اسم. |
| 0:35 | "All 3 tap yes at once" | Now all three say yes in the same instant. One gets it, and the others are told. | دلوقتي التلاتة وافقوا في نفس اللحظة. واحد حجز، والباقي عرفوا. |
| 0:50 | On a phone: "معلش عايز الغي معادي" | Patients can cancel by message. Nothing happens before they confirm. | المريض يقدر يلغي برسالة، ومفيش حاجة بتحصل قبل ما يأكد. |
| 1:05 | On a phone: "عندي ألم في الصدر" | It never gives medical advice. It sends the ambulance number and alerts the reception. | مابيديش نصيحة طبية. بيبعت رقم الإسعاف وينبه الاستقبال. |
| 1:20 | Both pages | This is a concept project with simulated services. I can adapt it to your clinic. | ده مشروع تجريبي بخدمات محاكاة، وأقدر أجهزه لعيادتك. |
