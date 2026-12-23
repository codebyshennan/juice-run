export function check(value: unknown): asserts value {
  if (!value) throw Error("invalid");
}
export function integer(n: number, min = 0, max = 100000000) {
  check(Number.isSafeInteger(n) && n >= min && n <= max);
  return n;
}
export type Item = { name: string; price: number };
export type Shop = {
  revl?: boolean;
  cane?: boolean;
  id: string;
  name: string;
  zalo: string;
  menu: Item[];
  fee: number;
};
export type Line = {
  index: number;
  qty: number;
  scoops?: number;
  note: string;
};
export type Payment =
  "payer" | "unpaid" | "pending" | "paid" | "waived" | "refunded";
export type Entry = {
  assisted?: string;
  contactId?: string;
  member?: boolean;
  saving?: number;
  shared?: number;
  link?: string;
  name: string;
  lines: Line[];
  subtotal: number;
  ref: string;
  version: number;
  due?: number;
  status?: Payment;
};
export type Bank = { bank: string; account: string; holder: string };
export type Run = {
  organizerName?: string;
  minutes?: number;
  shop: Shop;
  address: string;
  bank?: Bank;
  paidAt?: string;
  stage: number;
  entries: Record<string, Entry>;
  final?: boolean;
  total?: number;
  covered?: number;
};
export const proteinPrice = 15000;
export function lineTotal(menu: Item[], l: Line) {
  return l.qty * menu[l.index].price + (l.scoops ?? 0) * proteinPrice;
}
export function price(menu: Item[], lines: Line[], revl = false) {
  check(Array.isArray(lines) && lines.length && lines.length <= 60);
  return integer(
    lines.reduce((sum, l) => {
      check(typeof l.note === "string" && l.note.length <= 120);
      integer(l.qty, 1, 50);
      integer(l.index, 0, menu.length - 1);
      if (l.scoops !== undefined) {
        check(revl);
        integer(l.scoops, 0, l.qty);
      }
      return sum + lineTotal(menu, l);
    }, 0),
    1,
  );
}
export function split(total: number, weights: number[]) {
  const sum = weights.reduce((a, b) => a + b, 0);
  check(sum > 0);
  let cumulative = 0,
    last = 0;
  return weights.map((w) => {
    cumulative += w;
    const end = Number((BigInt(total) * BigInt(cumulative)) / BigInt(sum));
    const part = end - last;
    last = end;
    return part;
  });
}
export type Bill = {
  fee: number;
  service: number;
  tip?: number;
  other?: number;
  discount: number;
  mode: string;
  manual: number[];
  adjust: number[];
};
export function finalize(rows: Entry[], b: Bill, savings?: number[]) {
  check(rows.length && ["equal", "value", "manual", "host"].includes(b.mode));
  const values = rows.map((r) => r.subtotal),
    fee = integer(b.fee);
  const shipping =
    b.mode === "host"
      ? values.map(() => 0)
      : b.mode === "manual"
        ? values.map((_, i) => integer(b.manual[i]))
        : split(fee, b.mode === "value" ? values : values.map(() => 1));
  const covered = b.mode === "host" ? fee : 0;
  check(shipping.reduce((a, c) => a + c, covered) === fee);
  const extras = split(integer(b.service) - integer(b.discount), values);
  const shared = split(
    integer(b.tip ?? 0) + integer(b.other ?? 0),
    values.map(() => 1),
  );
  let total = covered;
  rows.forEach((r, i) => {
    r.due = integer(
      r.subtotal -
        (savings?.[i] ?? 0) +
        shipping[i] +
        extras[i] +
        shared[i] +
        integer(b.adjust[i], -100000000),
    );
    r.shared = shared[i];
    if (savings) r.saving = savings[i];
    r.status = r.due ? "unpaid" : "waived";
    total += r.due;
  });
  return { total, covered, final: true };
}
export function change(from: Payment, to: Payment, host: boolean) {
  if (from === to) return false;
  check(
    (from === "unpaid" && to === "pending") ||
      (host &&
        ((["pending", "unpaid"].includes(from) &&
          ["paid", "waived"].includes(to)) ||
          (from === "pending" && to === "unpaid") ||
          (from === "paid" && to === "refunded"))),
  );
  return true;
}
export function message(shop: Shop, rows: Entry[], address: string) {
  const items = new Map<string, number>();
  let count = 0;
  for (const row of rows)
    for (const l of row.lines) {
      const extra = l.scoops ?? 0;
      for (const [withProtein, n] of [l.qty - extra, extra].entries()) {
        if (!n) continue;
        const key =
          shop.menu[l.index].name +
          (withProtein ? " + 1 muỗng protein" : "") +
          (l.note ? " (" + l.note + ")" : "");
        items.set(key, (items.get(key) || 0) + n);
      }
      count += l.qty;
    }
  return [
    "Chào shop, cho mình đặt món nhé:",
    ...[...items].map(([k, v]) => "• " + v + " × " + k),
    "Tổng cộng: " + count + " món",
    "Giao đến: " + address,
    ...(shop.revl
      ? [
          "Có " +
            rows
              .filter((r) => r.member)
              .reduce(
                (sum, r) => sum + r.lines.reduce((a, l) => a + l.qty, 0),
                0,
              ) +
            " ly đăng ký ưu đãi REVL. Nhờ quán kiểm tra thẻ và xác nhận ưu đãi.",
        ]
      : []),
    "Cho mình xin tổng tiền, phí ship và thời gian giao hàng nhé. Cảm ơn!",
  ].join("\n");
}

export function usualLines(previous: Item[], current: Item[], lines: Line[]) {
  const matched: Line[] = [];
  for (const line of lines) {
    const name = previous[line.index]?.name;
    const index = current.findIndex((i) => i.name === name);
    if (
      index < 0 ||
      current.filter((i) => i.name === name).length !== 1 ||
      matched.some((l) => l.index === index)
    )
      return [];
    matched.push({ ...line, index });
  }
  return matched;
}

export function menuText(text: string) {
  return text
    .split(/\r?\n/)
    .flatMap((row) => {
      const parts = row
        .trim()
        .match(
          /^(.+?)\s+[.·\s-]*(\d{1,3}(?:[., ]\d{3})+|\d{1,8})\s*(k|đ|₫|vnd)?$/iu,
        );
      if (!parts) return [];
      const price =
        Number(parts[2].replace(/\D/g, "")) *
        (parts[3]?.toLowerCase() === "k" ? 1000 : 1);
      return price >= 1000 && price <= 100000000
        ? [parts[1].trim() + " " + price]
        : [];
    })
    .slice(0, 60)
    .join("\n");
}
export function weekday(date: string) {
  return new Date(Date.parse(date) + 7 * 3600000).getUTCDay();
}
export function savings(
  rows: Entry[],
  verified: string[],
  deadline: string,
  offer: string,
) {
  const day = weekday(deadline);
  check(
    Array.isArray(verified) &&
      [
        "daily",
        "none",
        ...(day === 1 ? ["monday"] : day === 6 || day === 0 ? ["weekend"] : []),
      ].includes(offer),
  );
  const counts = rows.map((r) =>
    r.member && verified.includes(r.ref)
      ? r.lines.reduce((s, l) => s + l.qty, 0)
      : 0,
  );
  const cups = counts.reduce((s, n) => s + n, 0);
  if (!cups || offer === "none") return rows.map(() => 0);
  const amount = rows.reduce(
    (s, r, i) =>
      s +
      (counts[i]
        ? r.subtotal -
          r.lines.reduce((a, l) => a + (l.scoops ?? 0) * proteinPrice, 0)
        : 0),
    0,
  );
  const discount =
    offer === "daily"
      ? Math.round(amount * 0.15)
      : offer === "monday"
        ? Math.round((amount / cups) * Math.floor(cups / 2) * 0.2)
        : Math.round((amount / cups) * Math.floor(cups / 4));
  return split(discount, counts);
}

export type Contact = {
  shared?: boolean;
  usual?: Line[];
  id: string;
  name: string;
  zalo: string;
};
export function zaloLink(value: string) {
  check(typeof value === "string" && value.length <= 120);
  const raw = value.trim();
  const phone = raw.replace(/[ .()-]/g, "").replace(/^\+?84(?=\d{9}$)/, "0");
  if (/^0\d{9}$/.test(phone)) return "https://zalo.me/" + phone;
  check(/^https:\/\/zalo\.me\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{1,79}\/?$/.test(raw));
  return raw.replace(/\/$/, "");
}
