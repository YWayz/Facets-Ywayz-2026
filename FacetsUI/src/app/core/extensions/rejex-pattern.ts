export const patterns = {
    // Same rule as the public registration form: a normal address (hyphens, plus signs, several dots) with a dot and a top-level domain; "a@b" is rejected.
    // The old pattern required one dotted/odd segment in the name and so refused ordinary addresses such as first-last@example.com.
    email: "^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\\.[A-Za-z]{2,}$",
    mobile: "^[0-9 +]*$"
};
