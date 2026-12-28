import { expect, test } from 'vitest';
import { isBarcode, productName } from './products';

test('checks the barcode’s last digit, so a misread is ignored', () => {
  expect(isBarcode('3017620422003')).toBe(true);
  expect(isBarcode('036000291452')).toBe(true);
  expect(isBarcode('96385074')).toBe(true);
  expect(isBarcode('3017620422004')).toBe(false);
  expect(isBarcode('../../etc')).toBe(false);
});

test('puts the brand in front unless it is already there', () => {
  expect(productName({ product_name: 'Nutella', brands: 'Nutella,Ferrero' })).toBe('Nutella');
  expect(productName({ product_name: 'Oat Drink', brands: 'Oatly' })).toBe('Oatly Oat Drink');
  expect(productName({ product_name_en: 'Milk', product_name: '牛奶' })).toBe('Milk');
  expect(productName({ product_name: ' ' })).toBeNull();
});
