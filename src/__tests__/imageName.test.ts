import { expect, test } from '@jest/globals';
import { imageFileName, safeUri } from '../share/imageName';

test('names the image after the ride', () => {
  expect(imageFileName('Situ cisawang morning ride!')).toBe('mooterio - Situ cisawang morning ride!.png');
  expect(imageFileName('Gowes pagi 🚴')).toBe('mooterio - Gowes pagi 🚴.png');
});

test('drops characters a file name cannot have', () => {
  expect(imageFileName(' BSD / Bintaro: "loop" #2 ')).toBe('mooterio - BSD Bintaro loop 2.png');
  expect(imageFileName('../..')).toBe('mooterio - Ride.png');
  expect(imageFileName('???')).toBe('mooterio - Ride.png');
});

test('escapes marks in the address without changing the name', () => {
  const uri = 'file:///cache/mooterio%20-%20Dad\'s%20ride!.png';
  expect(safeUri(uri)).toBe('file:///cache/mooterio%20-%20Dad%27s%20ride%21.png');
  expect(decodeURIComponent(safeUri(uri))).toBe(decodeURIComponent(uri));
});
