// NOIR is fictional. The .example domain is reserved and the phone number is not in service.
export const restaurant = {
  street: '9 Cinema Lane',
  city: 'Downtown, Cairo',
  phone: '+20 2 5550 0147',
  email: 'tables@noir.example',
  hours: [
    { days: 'Monday', time: 'Closed' },
    { days: 'Tuesday to Thursday', time: '18:00 to 23:30' },
    { days: 'Friday and Saturday', time: '13:00 to 00:30' },
    { days: 'Sunday', time: '18:00 to 23:30' },
  ],
}

export const phoneLink = `tel:${restaurant.phone.replaceAll(' ', '')}`
