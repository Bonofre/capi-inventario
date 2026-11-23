const hourEl = document.getElementById('currentHour');
const dayEl = document.getElementById('currentDay');
const dateEl = document.getElementById('currentDate');

const updateDateTime = () => {
  const now = new Date();

  if (hourEl) {
    hourEl.textContent = now.toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  if (dayEl) {
    dayEl.textContent = now.toLocaleDateString('es-ES', {
      weekday: 'long'
    }).toLocaleUpperCase('es-ES');
  }

  if (dateEl) {
    dateEl.textContent = now.toLocaleDateString('es-ES', {
      day: 'numeric',
      month: 'long'
    }).toLocaleUpperCase('es-ES');
  }
};

updateDateTime();
setInterval(updateDateTime, 1000 * 30);
