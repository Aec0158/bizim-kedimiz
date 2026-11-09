// Istanbul uses UTC+3. Fixed slots bound the private answer archive to 366 days.
export const answerSlot = timestamp => String(Math.floor((timestamp + 10800000) / 86400000) % 366)
