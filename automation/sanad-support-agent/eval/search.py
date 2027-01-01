"""Is the right section among the three that the model gets? docker compose run --rm tests python -m eval.search"""

import os

from sanad import db, knowledge

# question, what a model might search for instead, the section
CASES = [
    ("أقدر أرجع المنتج خلال كام يوم لو غيرت رأيي؟", "رد المنتج إذا تغير الرأي", "returns", 0),
    ("ينفع أرجع لمبة عشان مش عاجباني؟", "إرجاع مصباح", "returns", 0),
    ("جالي الطلب ناقص حاجة", "منتج مفقود", "returns", 1),
    ("لو رجعتوا الفلوس على الكارت بتاخد قد إيه؟", "متى تصل الرجعة للمال على البطاقة", "returns", 2),
    ("عايزة أبدل الأباجورة بواحدة تانية", "استبدال المصباح", "returns", 3),
    ("هستنى الأوردر قد إيه لحد ما يجي المنصورة؟", "مدة الشحن إلى المنصورة", "delivery", 0),
    ("الشحن لأسوان بكام؟", "تكلفة التوصيل أسوان", "delivery", 1),
    ("نقلت بيتي والأوردر لسه ماجاش", "تغيير مكان التسليم", "delivery", 2),
    ("المندوب عدّى وأنا في الشغل", "محاولة التوصيل الفاشلة", "delivery", 3),
    ("الأباجورة عليها ضمان قد إيه؟", "مدة الكفالة", "warranty", 0),
    ("السلك بطل يشتغل بعد 6 شهور، أعمل إيه؟", "إصلاح عطل كهربائي", "warranty", 1),
    ("أركب لمبة كام وات؟", "قدرة المصباح المناسبة", "products", 0),
    ("أقدر أعلق النجفة بنفسي؟", "تثبيت الثريا", "products", 1),
    ("ينفع أدفع كاش؟", "طرق السداد", "payment", 0),
    ("محتاجة فاتورة باسم الشركة", "فاتورة ضريبية", "payment", 1),
    ("How long would delivery to Alexandria take?", "shipping time Alexandria", "delivery", 0),
    ("Which bulb fits the Mada lamp?", "compatible bulb", "products", 0),
    ("Can I pay cash?", "payment methods", "payment", 0),
    ("My lamp came with a crack", "product arrived defective", "returns", 1),
    ("What happens if I'm not home?", "missed delivery", "delivery", 3),
]


def main() -> None:
    pool = db.open_pool(size=2)
    with pool.connection() as c:
        for name in ("words", "words and meaning"):
            model = os.environ.pop("EMBED_MODEL", None) if name == "words" else os.environ.get("EMBED_MODEL")
            if name != "words" and not model:
                continue
            for own in (False, True):
                first = three = 0
                for question, query, doc, n in CASES:
                    found = [
                        (s["doc"], s["n"])
                        for s in knowledge.search(c, query, "en" if question.isascii() else "ar", question if own else "")
                    ]
                    first, three = first + (found[:1] == [(doc, n)]), three + ((doc, n) in found)
                    if own and (doc, n) not in found:
                        print("   missed:", question, found)
                print(f"{name}, {'query and own words' if own else 'query only'}: first {first}, among three {three}, of {len(CASES)}")
            if model:
                os.environ["EMBED_MODEL"] = model
    pool.close()


if __name__ == "__main__":
    main()
