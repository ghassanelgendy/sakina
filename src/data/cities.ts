export type CalculationMethodId =
  | 'UmmAlQura'
  | 'Egyptian'
  | 'MuslimWorldLeague'
  | 'Karachi'
  | 'NorthAmerica'
  | 'Dubai'
  | 'Qatar'
  | 'Kuwait'
  | 'Turkey'
  | 'Singapore'
  | 'Tehran'
  | 'MoonsightingCommittee';

export interface CityOption {
  id: string;
  nameAr: string;
  countryAr: string;
  lat: number;
  lng: number;
  tz: string; // IANA timezone identifier
  method: CalculationMethodId;
}

/**
 * Curated offline city catalog (120+ cities across Arab & Muslim-majority regions and global hubs).
 * Coordinates represent approximate city centers; IANA timezone IDs ensure accurate DST handling.
 */
export const CITIES: CityOption[] = [
  // Saudi Arabia
  { id: 'makkah', nameAr: 'مكة المكرمة', countryAr: 'السعودية', lat: 21.4225, lng: 39.8262, tz: 'Asia/Riyadh', method: 'UmmAlQura' },
  { id: 'madinah', nameAr: 'المدينة المنورة', countryAr: 'السعودية', lat: 24.4672, lng: 39.6111, tz: 'Asia/Riyadh', method: 'UmmAlQura' },
  { id: 'riyadh', nameAr: 'الرياض', countryAr: 'السعودية', lat: 24.7136, lng: 46.6753, tz: 'Asia/Riyadh', method: 'UmmAlQura' },
  { id: 'jeddah', nameAr: 'جدة', countryAr: 'السعودية', lat: 21.4858, lng: 39.1925, tz: 'Asia/Riyadh', method: 'UmmAlQura' },
  { id: 'dammam', nameAr: 'الدمام', countryAr: 'السعودية', lat: 26.4207, lng: 50.0888, tz: 'Asia/Riyadh', method: 'UmmAlQura' },
  { id: 'khobar', nameAr: 'الخبر', countryAr: 'السعودية', lat: 26.2172, lng: 50.1971, tz: 'Asia/Riyadh', method: 'UmmAlQura' },
  { id: 'taif', nameAr: 'الطائف', countryAr: 'السعودية', lat: 21.2703, lng: 40.4158, tz: 'Asia/Riyadh', method: 'UmmAlQura' },
  { id: 'abha', nameAr: 'أبها', countryAr: 'السعودية', lat: 18.2164, lng: 42.5053, tz: 'Asia/Riyadh', method: 'UmmAlQura' },
  { id: 'tabuk', nameAr: 'تبوك', countryAr: 'السعودية', lat: 28.3835, lng: 36.5662, tz: 'Asia/Riyadh', method: 'UmmAlQura' },
  { id: 'buraidah', nameAr: 'بريدة', countryAr: 'السعودية', lat: 26.326, lng: 43.975, tz: 'Asia/Riyadh', method: 'UmmAlQura' },
  { id: 'hail', nameAr: 'حائل', countryAr: 'السعودية', lat: 27.5114, lng: 41.7208, tz: 'Asia/Riyadh', method: 'UmmAlQura' },
  { id: 'najran', nameAr: 'نجران', countryAr: 'السعودية', lat: 17.4933, lng: 44.1277, tz: 'Asia/Riyadh', method: 'UmmAlQura' },
  { id: 'jazan', nameAr: 'جازان', countryAr: 'السعودية', lat: 16.8892, lng: 42.5511, tz: 'Asia/Riyadh', method: 'UmmAlQura' },

  // Egypt
  { id: 'cairo', nameAr: 'القاهرة', countryAr: 'مصر', lat: 30.0444, lng: 31.2357, tz: 'Africa/Cairo', method: 'Egyptian' },
  { id: 'alexandria', nameAr: 'الإسكندرية', countryAr: 'مصر', lat: 31.2001, lng: 29.9187, tz: 'Africa/Cairo', method: 'Egyptian' },
  { id: 'giza', nameAr: 'الجيزة', countryAr: 'مصر', lat: 30.0131, lng: 31.2089, tz: 'Africa/Cairo', method: 'Egyptian' },
  { id: 'mansoura', nameAr: 'المنصورة', countryAr: 'مصر', lat: 31.0409, lng: 31.3785, tz: 'Africa/Cairo', method: 'Egyptian' },
  { id: 'tanta', nameAr: 'طنطا', countryAr: 'مصر', lat: 30.7865, lng: 31.0004, tz: 'Africa/Cairo', method: 'Egyptian' },
  { id: 'asyut', nameAr: 'أسيوط', countryAr: 'مصر', lat: 27.1809, lng: 31.1837, tz: 'Africa/Cairo', method: 'Egyptian' },
  { id: 'luxor', nameAr: 'الأقصر', countryAr: 'مصر', lat: 25.6872, lng: 32.6396, tz: 'Africa/Cairo', method: 'Egyptian' },
  { id: 'aswan', nameAr: 'أسوان', countryAr: 'مصر', lat: 24.0889, lng: 32.8998, tz: 'Africa/Cairo', method: 'Egyptian' },
  { id: 'portsaid', nameAr: 'بورسعيد', countryAr: 'مصر', lat: 31.2653, lng: 32.3019, tz: 'Africa/Cairo', method: 'Egyptian' },
  { id: 'suez', nameAr: 'السويس', countryAr: 'مصر', lat: 29.9668, lng: 32.5498, tz: 'Africa/Cairo', method: 'Egyptian' },
  { id: 'ismailia', nameAr: 'الإسماعيلية', countryAr: 'مصر', lat: 30.5965, lng: 32.2715, tz: 'Africa/Cairo', method: 'Egyptian' },
  { id: 'zagazig', nameAr: 'الزقازيق', countryAr: 'مصر', lat: 30.5877, lng: 31.502, tz: 'Africa/Cairo', method: 'Egyptian' },
  { id: 'sohag', nameAr: 'سوهاج', countryAr: 'مصر', lat: 26.5569, lng: 31.6948, tz: 'Africa/Cairo', method: 'Egyptian' },
  { id: 'hurghada', nameAr: 'الغردقة', countryAr: 'مصر', lat: 27.2579, lng: 33.8116, tz: 'Africa/Cairo', method: 'Egyptian' },

  // UAE, Qatar, Kuwait, Bahrain, Oman
  { id: 'dubai', nameAr: 'دبي', countryAr: 'الإمارات', lat: 25.2048, lng: 55.2708, tz: 'Asia/Dubai', method: 'Dubai' },
  { id: 'abudhabi', nameAr: 'أبو ظبي', countryAr: 'الإمارات', lat: 24.4539, lng: 54.3773, tz: 'Asia/Dubai', method: 'Dubai' },
  { id: 'sharjah', nameAr: 'الشارقة', countryAr: 'الإمارات', lat: 25.3463, lng: 55.4209, tz: 'Asia/Dubai', method: 'Dubai' },
  { id: 'alain', nameAr: 'العين', countryAr: 'الإمارات', lat: 24.2075, lng: 55.7447, tz: 'Asia/Dubai', method: 'Dubai' },
  { id: 'ajman', nameAr: 'عجمان', countryAr: 'الإمارات', lat: 25.4052, lng: 55.5136, tz: 'Asia/Dubai', method: 'Dubai' },
  { id: 'doha', nameAr: 'الدوحة', countryAr: 'قطر', lat: 25.2854, lng: 51.531, tz: 'Asia/Qatar', method: 'Qatar' },
  { id: 'kuwait', nameAr: 'الكويت', countryAr: 'الكويت', lat: 29.3759, lng: 47.9774, tz: 'Asia/Kuwait', method: 'Kuwait' },
  { id: 'manama', nameAr: 'المنامة', countryAr: 'البحرين', lat: 26.2285, lng: 50.586, tz: 'Asia/Bahrain', method: 'UmmAlQura' },
  { id: 'muscat', nameAr: 'مسقط', countryAr: 'عُمان', lat: 23.588, lng: 58.3829, tz: 'Asia/Muscat', method: 'UmmAlQura' },
  { id: 'salalah', nameAr: 'صلالة', countryAr: 'عُمان', lat: 17.0151, lng: 54.0924, tz: 'Asia/Muscat', method: 'UmmAlQura' },

  // Levant & Iraq & Yemen
  { id: 'jerusalem', nameAr: 'القدس', countryAr: 'فلسطين', lat: 31.7683, lng: 35.2137, tz: 'Asia/Jerusalem', method: 'Egyptian' },
  { id: 'gaza', nameAr: 'غزة', countryAr: 'فلسطين', lat: 31.5017, lng: 34.4668, tz: 'Asia/Gaza', method: 'Egyptian' },
  { id: 'ramallah', nameAr: 'رام الله', countryAr: 'فلسطين', lat: 31.9038, lng: 35.2034, tz: 'Asia/Hebron', method: 'Egyptian' },
  { id: 'nablus', nameAr: 'نابلس', countryAr: 'فلسطين', lat: 32.2211, lng: 35.2544, tz: 'Asia/Hebron', method: 'Egyptian' },
  { id: 'hebron', nameAr: 'الخليل', countryAr: 'فلسطين', lat: 31.5326, lng: 35.0998, tz: 'Asia/Hebron', method: 'Egyptian' },
  { id: 'amman', nameAr: 'عمّان', countryAr: 'الأردن', lat: 31.9454, lng: 35.9284, tz: 'Asia/Amman', method: 'Egyptian' },
  { id: 'irbid', nameAr: 'إربد', countryAr: 'الأردن', lat: 32.5568, lng: 35.8469, tz: 'Asia/Amman', method: 'Egyptian' },
  { id: 'zarqa', nameAr: 'الزرقاء', countryAr: 'الأردن', lat: 32.0728, lng: 36.088, tz: 'Asia/Amman', method: 'Egyptian' },
  { id: 'beirut', nameAr: 'بيروت', countryAr: 'لبنان', lat: 33.8938, lng: 35.5018, tz: 'Asia/Beirut', method: 'Egyptian' },
  { id: 'tripoli_lb', nameAr: 'طرابلس', countryAr: 'لبنان', lat: 34.4332, lng: 35.8497, tz: 'Asia/Beirut', method: 'Egyptian' },
  { id: 'damascus', nameAr: 'دمشق', countryAr: 'سوريا', lat: 33.5138, lng: 36.2765, tz: 'Asia/Damascus', method: 'Egyptian' },
  { id: 'aleppo', nameAr: 'حلب', countryAr: 'سوريا', lat: 36.2021, lng: 37.1343, tz: 'Asia/Damascus', method: 'Egyptian' },
  { id: 'homs', nameAr: 'حمص', countryAr: 'سوريا', lat: 34.7324, lng: 36.7137, tz: 'Asia/Damascus', method: 'Egyptian' },
  { id: 'baghdad', nameAr: 'بغداد', countryAr: 'العراق', lat: 33.3152, lng: 44.3661, tz: 'Asia/Baghdad', method: 'UmmAlQura' },
  { id: 'basra', nameAr: 'البصرة', countryAr: 'العراق', lat: 30.5085, lng: 47.7804, tz: 'Asia/Baghdad', method: 'UmmAlQura' },
  { id: 'mosul', nameAr: 'الموصل', countryAr: 'العراق', lat: 36.335, lng: 43.1189, tz: 'Asia/Baghdad', method: 'UmmAlQura' },
  { id: 'erbil', nameAr: 'أربيل', countryAr: 'العراق', lat: 36.1911, lng: 44.0092, tz: 'Asia/Baghdad', method: 'UmmAlQura' },
  { id: 'sanaa', nameAr: 'صنعاء', countryAr: 'اليمن', lat: 15.3694, lng: 44.191, tz: 'Asia/Aden', method: 'UmmAlQura' },
  { id: 'aden', nameAr: 'عدن', countryAr: 'اليمن', lat: 12.7855, lng: 45.0187, tz: 'Asia/Aden', method: 'UmmAlQura' },
  { id: 'taiz', nameAr: 'تعز', countryAr: 'اليمن', lat: 13.5789, lng: 44.0219, tz: 'Asia/Aden', method: 'UmmAlQura' },

  // North Africa & Sudan
  { id: 'casablanca', nameAr: 'الدار البيضاء', countryAr: 'المغرب', lat: 33.5731, lng: -7.5898, tz: 'Africa/Casablanca', method: 'MuslimWorldLeague' },
  { id: 'rabat', nameAr: 'الرباط', countryAr: 'المغرب', lat: 34.0209, lng: -6.8416, tz: 'Africa/Casablanca', method: 'MuslimWorldLeague' },
  { id: 'marrakesh', nameAr: 'مراكش', countryAr: 'المغرب', lat: 31.6295, lng: -7.9811, tz: 'Africa/Casablanca', method: 'MuslimWorldLeague' },
  { id: 'fes', nameAr: 'فاس', countryAr: 'المغرب', lat: 34.0181, lng: -5.0078, tz: 'Africa/Casablanca', method: 'MuslimWorldLeague' },
  { id: 'tangier', nameAr: 'طنجة', countryAr: 'المغرب', lat: 35.7595, lng: -5.834, tz: 'Africa/Casablanca', method: 'MuslimWorldLeague' },
  { id: 'agadir', nameAr: 'أكادير', countryAr: 'المغرب', lat: 30.4278, lng: -9.5981, tz: 'Africa/Casablanca', method: 'MuslimWorldLeague' },
  { id: 'algiers', nameAr: 'الجزائر', countryAr: 'الجزائر', lat: 36.7538, lng: 3.0588, tz: 'Africa/Algiers', method: 'Egyptian' },
  { id: 'oran', nameAr: 'وهران', countryAr: 'الجزائر', lat: 35.6971, lng: -0.6308, tz: 'Africa/Algiers', method: 'Egyptian' },
  { id: 'constantine', nameAr: 'قسنطينة', countryAr: 'الجزائر', lat: 36.365, lng: 6.6147, tz: 'Africa/Algiers', method: 'Egyptian' },
  { id: 'tunis', nameAr: 'تونس', countryAr: 'تونس', lat: 36.8065, lng: 10.1815, tz: 'Africa/Tunis', method: 'MuslimWorldLeague' },
  { id: 'sfax', nameAr: 'صفاقس', countryAr: 'تونس', lat: 34.7406, lng: 10.7603, tz: 'Africa/Tunis', method: 'MuslimWorldLeague' },
  { id: 'tripoli_ly', nameAr: 'طرابلس', countryAr: 'ليبيا', lat: 32.8872, lng: 13.1913, tz: 'Africa/Tripoli', method: 'Egyptian' },
  { id: 'benghazi', nameAr: 'بنغازي', countryAr: 'ليبيا', lat: 32.1194, lng: 20.0868, tz: 'Africa/Tripoli', method: 'Egyptian' },
  { id: 'khartoum', nameAr: 'الخرطوم', countryAr: 'السودان', lat: 15.5007, lng: 32.5599, tz: 'Africa/Khartoum', method: 'Egyptian' },
  { id: 'omdurman', nameAr: 'أم درمان', countryAr: 'السودان', lat: 15.6445, lng: 32.4777, tz: 'Africa/Khartoum', method: 'Egyptian' },
  { id: 'nouakchott', nameAr: 'نواكشوط', countryAr: 'موريتانيا', lat: 18.0735, lng: -15.9582, tz: 'Africa/Nouakchott', method: 'MuslimWorldLeague' },
  { id: 'mogadishu', nameAr: 'مقديشو', countryAr: 'الصومال', lat: 2.0469, lng: 45.3182, tz: 'Africa/Mogadishu', method: 'Egyptian' },
  { id: 'djibouti', nameAr: 'جيبوتي', countryAr: 'جيبوتي', lat: 11.8251, lng: 42.5903, tz: 'Africa/Djibouti', method: 'Egyptian' },

  // Turkey & Iran & South/SE Asia
  { id: 'istanbul', nameAr: 'إسطنبول', countryAr: 'تركيا', lat: 41.0082, lng: 28.9784, tz: 'Europe/Istanbul', method: 'Turkey' },
  { id: 'ankara', nameAr: 'أنقرة', countryAr: 'تركيا', lat: 39.9334, lng: 32.8597, tz: 'Europe/Istanbul', method: 'Turkey' },
  { id: 'izmir', nameAr: 'إزمير', countryAr: 'تركيا', lat: 38.4237, lng: 27.1428, tz: 'Europe/Istanbul', method: 'Turkey' },
  { id: 'bursa', nameAr: 'بورصة', countryAr: 'تركيا', lat: 40.1885, lng: 29.061, tz: 'Europe/Istanbul', method: 'Turkey' },
  { id: 'antalya', nameAr: 'أنطاليا', countryAr: 'تركيا', lat: 36.8969, lng: 30.7133, tz: 'Europe/Istanbul', method: 'Turkey' },
  { id: 'tehran', nameAr: 'طهران', countryAr: 'إيران', lat: 35.6892, lng: 51.389, tz: 'Asia/Tehran', method: 'Tehran' },
  { id: 'karachi', nameAr: 'كراتشي', countryAr: 'باكستان', lat: 24.8607, lng: 67.0011, tz: 'Asia/Karachi', method: 'Karachi' },
  { id: 'lahore', nameAr: 'لاهور', countryAr: 'باكستان', lat: 31.5204, lng: 74.3587, tz: 'Asia/Karachi', method: 'Karachi' },
  { id: 'islamabad', nameAr: 'إسلام أباد', countryAr: 'باكستان', lat: 33.6844, lng: 73.0479, tz: 'Asia/Karachi', method: 'Karachi' },
  { id: 'dhaka', nameAr: 'دكا', countryAr: 'بنغلاديش', lat: 23.8103, lng: 90.4125, tz: 'Asia/Dhaka', method: 'Karachi' },
  { id: 'delhi', nameAr: 'دلهي', countryAr: 'الهند', lat: 28.7041, lng: 77.1025, tz: 'Asia/Kolkata', method: 'Karachi' },
  { id: 'mumbai', nameAr: 'مومباي', countryAr: 'الهند', lat: 19.076, lng: 72.8777, tz: 'Asia/Kolkata', method: 'Karachi' },
  { id: 'hyderabad', nameAr: 'حيدر أباد', countryAr: 'الهند', lat: 17.385, lng: 78.4867, tz: 'Asia/Kolkata', method: 'Karachi' },
  { id: 'kualalumpur', nameAr: 'كوالالمبور', countryAr: 'ماليزيا', lat: 3.139, lng: 101.6869, tz: 'Asia/Kuala_Lumpur', method: 'Singapore' },
  { id: 'singapore', nameAr: 'سنغافورة', countryAr: 'سنغافورة', lat: 1.3521, lng: 103.8198, tz: 'Asia/Singapore', method: 'Singapore' },
  { id: 'jakarta', nameAr: 'جاكرتا', countryAr: 'إندونيسيا', lat: -6.2088, lng: 106.8456, tz: 'Asia/Jakarta', method: 'Singapore' },
  { id: 'surabaya', nameAr: 'سورابايا', countryAr: 'إندونيسيا', lat: -7.2575, lng: 112.7521, tz: 'Asia/Jakarta', method: 'Singapore' },
  { id: 'bandung', nameAr: 'باندونغ', countryAr: 'إندونيسيا', lat: -6.9175, lng: 107.6191, tz: 'Asia/Jakarta', method: 'Singapore' },
  { id: 'tashkent', nameAr: 'طشقند', countryAr: 'أوزبكستان', lat: 41.2995, lng: 69.2401, tz: 'Asia/Tashkent', method: 'MuslimWorldLeague' },
  { id: 'samarkand', nameAr: 'سمرقند', countryAr: 'أوزبكستان', lat: 39.627, lng: 66.975, tz: 'Asia/Samarkand', method: 'MuslimWorldLeague' },
  { id: 'baku', nameAr: 'باكو', countryAr: 'أذربيجان', lat: 40.4093, lng: 49.8671, tz: 'Asia/Baku', method: 'MuslimWorldLeague' },

  // Europe
  { id: 'london', nameAr: 'لندن', countryAr: 'المملكة المتحدة', lat: 51.5074, lng: -0.1278, tz: 'Europe/London', method: 'MoonsightingCommittee' },
  { id: 'birmingham', nameAr: 'برمنغهام', countryAr: 'المملكة المتحدة', lat: 52.4862, lng: -1.8904, tz: 'Europe/London', method: 'MoonsightingCommittee' },
  { id: 'manchester', nameAr: 'مانشستر', countryAr: 'المملكة المتحدة', lat: 53.4808, lng: -2.2426, tz: 'Europe/London', method: 'MoonsightingCommittee' },
  { id: 'paris', nameAr: 'باريس', countryAr: 'فرنسا', lat: 48.8566, lng: 2.3522, tz: 'Europe/Paris', method: 'MuslimWorldLeague' },
  { id: 'marseille', nameAr: 'مارسيليا', countryAr: 'فرنسا', lat: 43.2965, lng: 5.3698, tz: 'Europe/Paris', method: 'MuslimWorldLeague' },
  { id: 'lyon', nameAr: 'ليون', countryAr: 'فرنسا', lat: 45.764, lng: 4.8357, tz: 'Europe/Paris', method: 'MuslimWorldLeague' },
  { id: 'berlin', nameAr: 'برلين', countryAr: 'ألمانيا', lat: 52.52, lng: 13.405, tz: 'Europe/Berlin', method: 'MuslimWorldLeague' },
  { id: 'munich', nameAr: 'ميونخ', countryAr: 'ألمانيا', lat: 48.1351, lng: 11.582, tz: 'Europe/Berlin', method: 'MuslimWorldLeague' },
  { id: 'frankfurt', nameAr: 'فرانكفورت', countryAr: 'ألمانيا', lat: 50.1109, lng: 8.6821, tz: 'Europe/Berlin', method: 'MuslimWorldLeague' },
  { id: 'amsterdam', nameAr: 'أمستردام', countryAr: 'هولندا', lat: 52.3676, lng: 4.9041, tz: 'Europe/Amsterdam', method: 'MuslimWorldLeague' },
  { id: 'brussels', nameAr: 'بروكسل', countryAr: 'بلجيكا', lat: 50.8503, lng: 4.3517, tz: 'Europe/Brussels', method: 'MuslimWorldLeague' },
  { id: 'madrid', nameAr: 'مدريد', countryAr: 'إسبانيا', lat: 40.4168, lng: -3.7038, tz: 'Europe/Madrid', method: 'MuslimWorldLeague' },
  { id: 'barcelona', nameAr: 'برشلونة', countryAr: 'إسبانيا', lat: 41.3874, lng: 2.1686, tz: 'Europe/Madrid', method: 'MuslimWorldLeague' },
  { id: 'rome', nameAr: 'روما', countryAr: 'إيطاليا', lat: 41.9028, lng: 12.4964, tz: 'Europe/Rome', method: 'MuslimWorldLeague' },
  { id: 'milan', nameAr: 'ميلانو', countryAr: 'إيطاليا', lat: 45.4642, lng: 9.19, tz: 'Europe/Rome', method: 'MuslimWorldLeague' },
  { id: 'vienna', nameAr: 'فيينا', countryAr: 'النمسا', lat: 48.2082, lng: 16.3738, tz: 'Europe/Vienna', method: 'MuslimWorldLeague' },
  { id: 'stockholm', nameAr: 'ستوكهولم', countryAr: 'السويد', lat: 59.3293, lng: 18.0686, tz: 'Europe/Stockholm', method: 'MuslimWorldLeague' },
  { id: 'oslo', nameAr: 'أوسلو', countryAr: 'النرويج', lat: 59.9139, lng: 10.7522, tz: 'Europe/Oslo', method: 'MuslimWorldLeague' },
  { id: 'sarajevo', nameAr: 'سراييفو', countryAr: 'البوسنة والهرسك', lat: 43.8563, lng: 18.4131, tz: 'Europe/Sarajevo', method: 'MuslimWorldLeague' },
  { id: 'zurich', nameAr: 'زيورخ', countryAr: 'سويسرا', lat: 47.3769, lng: 8.5417, tz: 'Europe/Zurich', method: 'MuslimWorldLeague' },
  { id: 'moscow', nameAr: 'موسكو', countryAr: 'روسيا', lat: 55.7558, lng: 37.6173, tz: 'Europe/Moscow', method: 'MuslimWorldLeague' },

  // Americas, Sub-Saharan Africa & Oceania
  { id: 'newyork', nameAr: 'نيويورك', countryAr: 'الولايات المتحدة', lat: 40.7128, lng: -74.006, tz: 'America/New_York', method: 'NorthAmerica' },
  { id: 'chicago', nameAr: 'شيكاغو', countryAr: 'الولايات المتحدة', lat: 41.8781, lng: -87.6298, tz: 'America/Chicago', method: 'NorthAmerica' },
  { id: 'houston', nameAr: 'هيوستن', countryAr: 'الولايات المتحدة', lat: 29.7604, lng: -95.3698, tz: 'America/Chicago', method: 'NorthAmerica' },
  { id: 'losangeles', nameAr: 'لوس أنجلوس', countryAr: 'الولايات المتحدة', lat: 34.0522, lng: -118.2437, tz: 'America/Los_Angeles', method: 'NorthAmerica' },
  { id: 'dearborn', nameAr: 'ديربورن', countryAr: 'الولايات المتحدة', lat: 42.3223, lng: -83.1763, tz: 'America/Detroit', method: 'NorthAmerica' },
  { id: 'washington', nameAr: 'واشنطن', countryAr: 'الولايات المتحدة', lat: 38.9072, lng: -77.0369, tz: 'America/New_York', method: 'NorthAmerica' },
  { id: 'toronto', nameAr: 'تورونتو', countryAr: 'كندا', lat: 43.6532, lng: -79.3832, tz: 'America/Toronto', method: 'NorthAmerica' },
  { id: 'montreal', nameAr: 'مونتريال', countryAr: 'كندا', lat: 45.5017, lng: -73.5673, tz: 'America/Toronto', method: 'NorthAmerica' },
  { id: 'vancouver', nameAr: 'فانكوفر', countryAr: 'كندا', lat: 49.2827, lng: -123.1207, tz: 'America/Vancouver', method: 'NorthAmerica' },
  { id: 'ottawa', nameAr: 'أوتاوا', countryAr: 'كندا', lat: 45.4215, lng: -75.6972, tz: 'America/Toronto', method: 'NorthAmerica' },
  { id: 'lagos', nameAr: 'لاغوس', countryAr: 'نيجيريا', lat: 6.5244, lng: 3.3792, tz: 'Africa/Lagos', method: 'MuslimWorldLeague' },
  { id: 'kano', nameAr: 'كانو', countryAr: 'نيجيريا', lat: 12.0022, lng: 8.592, tz: 'Africa/Lagos', method: 'MuslimWorldLeague' },
  { id: 'nairobi', nameAr: 'نيروبي', countryAr: 'كينيا', lat: -1.2921, lng: 36.8219, tz: 'Africa/Nairobi', method: 'MuslimWorldLeague' },
  { id: 'capetown', nameAr: 'كيب تاون', countryAr: 'جنوب إفريقيا', lat: -33.9249, lng: 18.4241, tz: 'Africa/Johannesburg', method: 'MuslimWorldLeague' },
  { id: 'sydney', nameAr: 'سيدني', countryAr: 'أستراليا', lat: -33.8688, lng: 151.2093, tz: 'Australia/Sydney', method: 'MuslimWorldLeague' },
  { id: 'melbourne', nameAr: 'ملبورن', countryAr: 'أستراليا', lat: -37.8136, lng: 144.9631, tz: 'Australia/Melbourne', method: 'MuslimWorldLeague' },
  { id: 'tokyo', nameAr: 'طوكيو', countryAr: 'اليابان', lat: 35.6762, lng: 139.6503, tz: 'Asia/Tokyo', method: 'MuslimWorldLeague' },
];

const deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The first listed city in the phone's own time zone, or Makkah. */
export const DEFAULT_CITY: CityOption = CITIES.find((city) => city.tz === deviceTimeZone) ?? CITIES[0];
