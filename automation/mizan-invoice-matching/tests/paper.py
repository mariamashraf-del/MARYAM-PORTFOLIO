"""Small invoices as PDF files, written by hand so that the tests need no other program."""


def pdf(pieces: list[tuple[float, float, str]], pages: int = 1) -> bytes:
    """Pieces of Latin text at x and y, measured in points from the top left of an A4 page."""

    def esc(s):
        return s.replace("\\", r"\\").replace("(", r"\(").replace(")", r"\)")

    stream = "BT /F 10 Tf " + " ".join(f"1 0 0 1 {x} {842 - y} Tm ({esc(s)}) Tj" for x, y, s in pieces) + " ET"
    kids = " ".join(f"{4 + i} 0 R" for i in range(pages))
    objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        f"<< /Type /Pages /Kids [{kids}] /Count {pages} >>",
        f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream",
    ]
    objects += [
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 3 0 R /Resources << /Font << /F << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>"
    ] * pages
    out, places = b"%PDF-1.4\n", []
    for n, o in enumerate(objects, 1):
        places.append(len(out))
        out += f"{n} 0 obj\n{o}\nendobj\n".encode("latin-1")
    start = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode() + b"".join(f"{p:010d} 00000 n \n".encode() for p in places)
    return out + f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{start}\n%%EOF".encode()


def invoice(
    number,
    order,
    lines,
    tax_no="201-554-318",
    iban="EG890000990001000000201554318",
    day="05/12/2026",
    net=None,
    tax=None,
    total=None,
    words=("Invoice no:", "Subtotal", "VAT 14%", "Total due"),
    note="",
) -> bytes:
    """lines: (name, quantity, price in cents). Sums are right unless they are given."""
    net = net if net is not None else sum(round(q * p) for _, q, p in lines)
    tax = tax if tax is not None else round(net * 0.14)
    total = total if total is not None else net + tax
    eur = lambda c: f"{c / 100:,.2f}"  # noqa: E731
    out = [
        (50, 50, "Some Supplier"),
        (50, 66, f"Tax registration {tax_no}"),
        (350, 50, f"{words[0]} {number}"),
        (350, 66, f"Invoice date: {day}"),
        (350, 82, f"Your order: {order}"),
        (50, 110, note),
    ]
    titles = (
        ("Description", "Qty", "Unit price", "Amount")
        if words[0].startswith("Invoice")
        else ("What you got", "How many", "Each", "Comes to")
    )
    out += [(x, 150, s) for x, s in zip((50, 300, 380, 480), titles, strict=True)]
    y = 170
    for name, q, p in lines:
        out += [(50, y, name), (300, y, f"{q:g}"), (380, y, eur(p)), (480, y, eur(round(q * p)))]
        y += 18
    out += [
        (350, y + 20, words[1]),
        (480, y + 20, eur(net)),
        (350, y + 38, words[2]),
        (480, y + 38, eur(tax)),
        (350, y + 56, words[3]),
        (480, y + 56, eur(total)),
        (50, y + 90, f"IBAN {iban}"),
    ]
    return pdf([p for p in out if p[2]])
