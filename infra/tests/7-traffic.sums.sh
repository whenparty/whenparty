bytes=$(counted tx_bytes)
packets=$(counted tx_packets)
charge=$((bytes * 105 / 100 + packets * 20))
sum '7-1' "$bytes bytes in $packets packets take $charge bytes, also below zero" 'balance=1 unseen-traffic' $((gigabyte - charge - 5000)) $((gigabyte - charge))
sum '7-1' '20 seconds add 20 / 86,400 of the growth of a day' 'balance=100 unseen-time' $((300 * gigabyte)) $((330 * gigabyte))
sum '7-1' 'the balance grows up to 360 GB' 'balance=359 unseen-time' $((360 * gigabyte)) $((360 * gigabyte))
sum '7-4' "a start of the VPS takes 10 GB that nobody counted beside the $charge bytes since it" 'balance=300 restarted' $((290 * gigabyte - charge - 5000)) $((290 * gigabyte - charge))
sum '7-4' "an interface that counts from zero again takes 10 GB that nobody counted beside the $charge bytes since then" 'balance=300 recounted' $((290 * gigabyte - charge - 5000)) $((290 * gigabyte - charge))
sum '7-4' 'without a value the balance starts at 30 GB' missing $((30 * gigabyte)) $((30 * gigabyte))
level '7-6' 'a balance of 180 GB is not low' balance=180.01 ok
level '7-6' 'a balance below 180 GB is low' balance=179.99 low
level '7-6' 'a balance with which the sites stop is low' balance=5 low
level '7-6' 'a balance counted 140 seconds ago is not low' 'balance=300 counted-ago=140' ok
level '7-6' 'nobody says whether the balance is low when the last count is 160 seconds old' 'balance=300 counted-ago=160' unknown
level '7-6' 'a balance counted just before the default route goes is not low' 'balance=300 then-no-route' ok
level '7-6' 'nobody says whether the balance is low when the value cannot be read' 'balance=300 then-unreadable' unknown
level '7-6' 'nobody says whether the balance is low when the last count is from before the last start' 'balance=300 counted-before-start' unknown
level '7-6' 'nobody says whether the balance is low when the kernel does not limit the sites' 'balance=300 sites-unlimited' unknown
level '7-6' 'nobody says whether the balance is low when the kernel does not limit the programs' 'balance=300 programs-unlimited' unknown
