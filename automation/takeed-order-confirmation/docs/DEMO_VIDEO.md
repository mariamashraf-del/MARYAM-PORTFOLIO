# Demo video

[demo.mp4](demo.mp4) is a silent recording of the running system, with captions. `scripts/record-demo.mjs` makes it again after a change.

To present the project yourself, record your screen with your own voice. Two minutes is enough.

## Prepare

1. Start from empty data: `docker compose down -v`, then `docker compose up -d`.
2. Put the sandbox and the office side by side, at 1920 × 1080 and 110% zoom.
3. Sign in to the office before you record.
4. Close other tabs, notifications and bookmarks. Keep `.env` off the screen.

## Script

| Time | On screen | English | Arabic |
| --- | --- | --- | --- |
| 0:00 | Both pages | When customers pay at the door, every refused parcel costs the shop twice. I built a system that asks first. | لما العميل بيدفع عند الاستلام، كل شحنة بترجع بتكلف المتجر مرتين. بنيت نظام بيسأل الأول. |
| 0:15 | Click "Address without a building" | This order has no building number. The customer gets a WhatsApp message at once. | الطلب ده ناقصه رقم العمارة. العميل بتوصله رسالة على واتساب فورًا. |
| 0:25 | Tap "تأكيد الطلب" | They confirm, and the system asks only for what is missing. | العميل أكد، والنظام طلب الناقص بس. |
| 0:35 | Write "عمارة ٢٢ الدور الخامس" | They answer in their own words. The address is completed and the courier is booked. | رد بأسلوبه، والعنوان اكتمل، والشحنة اتحجزت. |
| 0:50 | Click "Refused twice before", then confirm | This customer refused two deliveries. Even after a yes, a person decides. | العميل ده رفض الاستلام مرتين. حتى لو أكد، القرار لموظف. |
| 1:05 | Open the order in the office | The team sees the reason, the risk point by point, and the whole conversation. | الفريق شايف السبب، وتفاصيل الخطورة، والمحادثة كاملة. |
| 1:20 | Set the courier to "Is down", click "Regular customer" | Now I break the courier's system. The order waits and is tried again. | دلوقتي هوقف نظام شركة الشحن. الطلب بيستنى ويتجرب تاني. |
| 1:35 | Set the courier to "Works" | It's back, and the parcel is booked without anyone's help. | رجع يشتغل، والشحنة اتحجزت من غير تدخل حد. |
| 1:45 | n8n, workflow "Customer message" | The AI only reads. Clear rules decide, and each one is tested. | الذكاء الاصطناعي بيقرأ بس. القرار لقواعد واضحة ومختبرة. |
| 1:55 | Both pages | This is a concept project with simulated services. I can adapt it to your shop and courier. | ده مشروع تجريبي بخدمات محاكاة، وأقدر أجهزه لمتجرك وشركة الشحن بتاعتك. |

Say that the services are simulated. A client will respect it, and it saves an awkward question later.
