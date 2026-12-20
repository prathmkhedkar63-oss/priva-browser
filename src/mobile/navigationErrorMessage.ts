export function getNavigationErrorMessage(errorCode: number): string {
  switch (errorCode) {
    case -2:
      return 'The domain name could not be found. Check the URL or your internet connection.';
    case -6:
      return 'PRIVA could not connect to this site. Check your internet connection.';
    case -8:
      return 'The site took too long to respond. Try again when your connection is stable.';
    default:
      return 'PRIVA could not load this page. Check your connection and try again.';
  }
}
