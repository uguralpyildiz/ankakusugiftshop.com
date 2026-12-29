/** Form doğrulama kuralları. Her kural hata metni ya da boş değer döndürür. */
const digits = (value) => String(value).replace(/\D/g, '');

export const rules = {
  required: (message = 'Bu alanı doldurun.') => (value) => (String(value ?? '').trim() ? '' : message),
  minLength: (length, message) => (value) => (String(value).trim().length >= length ? '' : message || `En az ${length} karakter girin.`),
  email: () => (value) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value).trim()) ? '' : 'E-posta adresini ad@ornek.com biçiminde yazın.'),
  phone: () => (value) => (/^(90)?5\d{9}$/.test(digits(value).replace(/^0/, '')) ? '' : 'Cep telefonunu 05xx xxx xx xx biçiminde yazın.'),
  password: () => (value) => {
    const text = String(value);
    if (text.length < 8) return 'Şifre en az 8 karakter olmalı.';
    return /[a-zçğıöşü]/i.test(text) && /\d/.test(text) ? '' : 'Şifrede en az bir harf ve bir rakam kullanın.';
  },
  same: (getOther, message) => (value) => (value === getOther() ? '' : message),
  checked: (message) => (value) => (value ? '' : message),
  taxNumber: () => (value) => (digits(value).length === 10 ? '' : 'Vergi numarası 10 haneli olmalı.'),
  cardNumber: () => (value) => (isCardNumber(value) ? '' : 'Kart numarasını kontrol edin.'),
  cardExpiry: () => (value) => {
    const match = /^(\d{2})\s*\/\s*(\d{2})$/.exec(String(value).trim());
    if (!match) return 'Son kullanma tarihini AA/YY biçiminde yazın.';
    const month = Number(match[1]);
    if (month < 1 || month > 12) return 'Ay 01 ile 12 arasında olmalı.';
    const end = new Date(2000 + Number(match[2]), month, 1);
    return end > new Date() ? '' : 'Bu kartın süresi dolmuş.';
  },
  cvc: () => (value) => (/^\d{3,4}$/.test(String(value)) ? '' : 'Kartın arkasındaki 3 haneli kodu yazın.'),
};

/** Luhn denetimi: numaranın biçimsel olarak geçerli olup olmadığına bakar, hiçbir yere göndermez. */
export function isCardNumber(value) {
  const number = digits(value);
  if (number.length < 15 || number.length > 16) return false;
  let sum = 0;
  [...number].reverse().forEach((char, index) => {
    let n = Number(char);
    if (index % 2) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  });
  return sum % 10 === 0;
}

export function cardBrand(value) {
  const number = digits(value);
  if (/^4/.test(number)) return 'visa';
  if (/^(5[1-5]|2[2-7])/.test(number)) return 'mastercard';
  if (/^9792/.test(number)) return 'troy';
  if (/^3[47]/.test(number)) return 'amex';
  return '';
}

/** Alanları kurallara göre denetler: { alan: [kural, ...] } → { alan: 'hata' } */
export function validate(values, schema) {
  const errors = {};
  Object.entries(schema).forEach(([name, checks]) => {
    for (const check of [].concat(checks)) {
      const message = check(values[name], values);
      if (message) { errors[name] = message; break; }
    }
  });
  return errors;
}

/** Yazarken biçimlendirme */
export const masks = {
  phone(value) {
    let n = digits(value);
    if (n.startsWith('90')) n = n.slice(2);
    if (n && !n.startsWith('0')) n = `0${n}`;
    n = n.slice(0, 11);
    return [n.slice(0, 4), n.slice(4, 7), n.slice(7, 9), n.slice(9, 11)].filter(Boolean).join(' ');
  },
  card: (value) => digits(value).slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 '),
  expiry(value) {
    const n = digits(value).slice(0, 4);
    return n.length > 2 ? `${n.slice(0, 2)}/${n.slice(2)}` : n;
  },
  cvc: (value) => digits(value).slice(0, 4),
  digits: (value) => digits(value),
};
