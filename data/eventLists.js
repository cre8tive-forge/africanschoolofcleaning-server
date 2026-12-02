export const eventLists = [
  {
    key: "summit-2027",
    title: "Africa Cleaning & Laundry Business Summit",
    shortTitle: "Africa Cleaning & Laundry Business Summit",
    edition: "The Inaugural Edition",
    theme: "START. GROW. SCALE.",
    tagline: "Africa's annual gathering for cleaning and laundry entrepreneurs",
    path: "/events/africa-cleaning-summit",
    eventAt: "2027-01-30T09:00:00.000Z",
    dateLabel: "30th January 2027",
    venue: "Venue to be announced",
    mode: "Physical and virtual",
    attendanceChoice: true,
    flyer: "cleaningSummit.webp",
    summary:
      "The inaugural Africa Cleaning & Laundry Business Summit brings entrepreneurs together to start, grow and scale cleaning and laundry businesses across Africa. Join in person or follow the virtual stream.",
  },
  {
    key: "masterclass-abuja",
    title: "Dominate Your Cleaning Business Masterclass 2027",
    shortTitle: "Dominate your Cleaning Business Masterclass Abuja",
    edition: "Abuja Edition",
    theme: "",
    tagline: "A physical masterclass for cleaning business owners",
    path: "/events/masterclass-abuja",
    eventAt: "2027-02-25T09:00:00.000Z",
    dateLabel: "25th February 2027",
    venue: "Venue to be announced",
    mode: "Physical",
    attendanceChoice: false,
    flyer: "masterclassAbuja.webp",
    summary:
      "The Abuja edition of Dominate Your Cleaning Business Masterclass 2027 is a physical programme for cleaning entrepreneurs who want clearer systems, stronger operations and growth.",
  },
  {
    key: "masterclass-lagos",
    title: "Dominate Your Cleaning Business Masterclass 2027",
    shortTitle: "Dominate your Cleaning Business Masterclass Lagos",
    edition: "Lagos Edition",
    theme: "",
    tagline: "A physical masterclass for cleaning business owners",
    path: "/events/masterclass-lagos",
    eventAt: "2027-03-13T09:00:00.000Z",
    dateLabel: "13th March 2027",
    venue: "Oriental Hotel, VI Lagos",
    mode: "Physical",
    attendanceChoice: false,
    flyer: "masterclassLagos.webp",
    summary:
      "The Lagos edition of Dominate Your Cleaning Business Masterclass 2027 takes place at Oriental Hotel, Victoria Island. Join other cleaning entrepreneurs for a focused physical masterclass.",
  },
  {
    key: "masterclass-ghana",
    title: "Dominate Your Cleaning Business Masterclass 2027",
    shortTitle: "Dominate your Cleaning Business Masterclass Ghana",
    edition: "Ghana Edition",
    theme: "",
    tagline: "A physical masterclass for cleaning business owners",
    path: "/events/masterclass-ghana",
    eventAt: "2027-03-19T09:00:00.000Z",
    dateLabel: "19th March 2027",
    venue: "Venue to be announced",
    mode: "Physical",
    attendanceChoice: false,
    flyer: "masterclassGhana.webp",
    summary:
      "The Ghana edition of Dominate Your Cleaning Business Masterclass 2027 is a physical programme for cleaning entrepreneurs ready to strengthen and grow their business.",
  },
];

export const eventListByKey = (key) => eventLists.find((item) => item.key === key) || null;

export const COURSE_WAITLIST_KEY = "course-intake";
