/**
 * İller ve tahmini taşıma süresi (iş günü): [en az, en çok].
 * Büyükşehirlerde ilçe önerileri de bulunur; diğer illerde ilçe elle yazılır.
 */
const NEAR = [1, 2];
const MID = [2, 3];
const FAR = [2, 4];

const ZONES = [
  [NEAR, 'Ankara, Balıkesir, Bilecik, Bolu, Bursa, Çanakkale, Düzce, Edirne, Eskişehir, İstanbul, İzmir, Kırklareli, Kocaeli, Kütahya, Manisa, Sakarya, Tekirdağ, Yalova'],
  [MID, 'Adana, Afyonkarahisar, Aksaray, Amasya, Antalya, Aydın, Bartın, Burdur, Çankırı, Çorum, Denizli, Giresun, Isparta, Karabük, Karaman, Kastamonu, Kayseri, Kırıkkale, Kırşehir, Konya, Mersin, Muğla, Nevşehir, Niğde, Ordu, Osmaniye, Samsun, Sinop, Sivas, Tokat, Trabzon, Uşak, Yozgat, Zonguldak'],
  [FAR, 'Adıyaman, Ağrı, Ardahan, Artvin, Batman, Bayburt, Bingöl, Bitlis, Diyarbakır, Elazığ, Erzincan, Erzurum, Gaziantep, Gümüşhane, Hakkâri, Hatay, Iğdır, Kahramanmaraş, Kars, Kilis, Malatya, Mardin, Muş, Rize, Siirt, Şanlıurfa, Şırnak, Tunceli, Van'],
];

export const CITIES = ZONES
  .flatMap(([days, names]) => names.split(', ').map((name) => ({ name, days })))
  .sort((a, b) => a.name.localeCompare(b.name, 'tr'));

const cityIndex = new Map(CITIES.map((city) => [city.name, city]));
export const getCity = (name) => cityIndex.get(name);

export const DISTRICTS = {
  İstanbul: 'Adalar, Arnavutköy, Ataşehir, Avcılar, Bağcılar, Bahçelievler, Bakırköy, Başakşehir, Bayrampaşa, Beşiktaş, Beykoz, Beylikdüzü, Beyoğlu, Büyükçekmece, Çatalca, Çekmeköy, Esenler, Esenyurt, Eyüpsultan, Fatih, Gaziosmanpaşa, Güngören, Kadıköy, Kâğıthane, Kartal, Küçükçekmece, Maltepe, Pendik, Sancaktepe, Sarıyer, Silivri, Sultanbeyli, Sultangazi, Şile, Şişli, Tuzla, Ümraniye, Üsküdar, Zeytinburnu'.split(', '),
  Ankara: 'Akyurt, Altındağ, Ayaş, Balâ, Beypazarı, Çamlıdere, Çankaya, Çubuk, Elmadağ, Etimesgut, Evren, Gölbaşı, Güdül, Haymana, Kahramankazan, Kalecik, Keçiören, Kızılcahamam, Mamak, Nallıhan, Polatlı, Pursaklar, Sincan, Şereflikoçhisar, Yenimahalle'.split(', '),
  İzmir: 'Aliağa, Balçova, Bayındır, Bayraklı, Bergama, Beydağ, Bornova, Buca, Çeşme, Çiğli, Dikili, Foça, Gaziemir, Güzelbahçe, Karabağlar, Karaburun, Karşıyaka, Kemalpaşa, Kınık, Kiraz, Konak, Menderes, Menemen, Narlıdere, Ödemiş, Seferihisar, Selçuk, Tire, Torbalı, Urla'.split(', '),
  Bursa: 'Büyükorhan, Gemlik, Gürsu, Harmancık, İnegöl, İznik, Karacabey, Keles, Kestel, Mudanya, Mustafakemalpaşa, Nilüfer, Orhaneli, Orhangazi, Osmangazi, Yenişehir, Yıldırım'.split(', '),
  Antalya: 'Akseki, Aksu, Alanya, Demre, Döşemealtı, Elmalı, Finike, Gazipaşa, Gündoğmuş, İbradı, Kaş, Kemer, Kepez, Konyaaltı, Korkuteli, Kumluca, Manavgat, Muratpaşa, Serik'.split(', '),
};
