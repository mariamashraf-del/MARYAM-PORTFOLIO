export const clinic = {
  phone: '+971 4 000 0142',
  email: 'hello@clinova.example',
  address: ['Clinova', 'Level 2, 18 Sidr Lane', 'Al Quoz, Dubai'],
  hours: [['Monday to Friday', '08:00 to 20:00'], ['Saturday', '09:00 to 15:00'], ['Sunday', 'Closed']],
}
export const aed = (n: number) => `AED ${n.toLocaleString('en-US')}`
