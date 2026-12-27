import { Platform } from 'react-native';

export const phoneBrand = () => (Platform.OS === 'android' ? Platform.constants.Manufacturer : '');
/** Redmi and Poco phones say "Xiaomi" here. */
export const isXiaomi = () => /xiaomi|redmi|poco/i.test(phoneBrand());
export const isSamsung = () => /samsung/i.test(phoneBrand());
