/**
 * Well-known weak passwords and the pieces people build them from, roughly most common first. This
 * is a short illustrative list, not a breach database.
 * @type {readonly string[]}
 */
export const COMMON = Object.freeze(
  `
123456 password 123456789 12345678 12345 qwerty 1234567 111111 123123 1234567890 abc123 1234
password1 iloveyou 000000 admin letmein welcome monkey dragon sunshine princess football baseball
qwerty123 1q2w3e4r 1q2w3e4r5t 1qaz2wsx qazwsx qwertyuiop asdfghjkl zxcvbnm asdf qwer zxcv secret
master superman batman trustno1 shadow michael jennifer jordan hunter ranger soccer hockey killer
george charlie andrew michelle love jessica pepper daniel access joshua maggie starwars silver
william dallas yankees ashley amanda orange biteme freedom computer thunder ginger hammer summer
corvette austin merlin matthew golfer cheese diamond nascar jackson cameron 654321 patrick chelsea
black richard bigdog samsung mustang whatever hello nothing pass test guest root user login
administrator changeme default passw0rd qwe123 q1w2e3r4 zaq12wsx 112233 121212 123321 666666 696969
777777 888888 987654321 159753 147258369 123qwe pokemon minecraft google facebook apple android
internet server system oracle cisco linux windows office company temp temporary private forever
family friend friends angel angels baby babygirl lovely flower butterfly chocolate cookie purple
blue green yellow red white pink rainbow star stars tiger lion eagle eagles phoenix wizard magic
ninja pirate knight king queen prince lucky happy smile heaven jesus christ blessed faith hope
money dollar rich power winner champion player gamer legend matrix galaxy spider spiderman ironman
marvel avengers harry potter gandalf frodo snoopy mickey minnie donald buddy bailey bella max
charlie1 daisy lucy molly rocky sophie oliver oscar cooper jack jake jason justin james john
robert david thomas joseph christopher anthony mark paul steven kevin brian edward ronald timothy
jeffrey ryan jacob nicholas eric jonathan stephen larry scott brandon benjamin samuel gregory
alexander alex frank raymond dennis jerry tyler aaron jose adam nathan henry peter kyle mary
patricia linda elizabeth barbara susan sarah karen lisa nancy betty margaret sandra emily donna
carol amy angela melissa deborah stephanie rebecca laura helen sharon cynthia kathleen anna emma
nicole samantha katherine rachel maria heather diane julie victoria olivia lauren hannah megan
andrea grace natalie london paris berlin texas america england canada india china japan mexico
brazil liverpool arsenal barcelona chicago boston newyork monday tuesday wednesday thursday friday
saturday sunday january february march april may june july august september october november
december spring autumn winter correcthorsebatterystaple opensesame iloveu loveyou mypassword
mypass newpassword security
`
    .trim()
    .split(/\s+/),
);
