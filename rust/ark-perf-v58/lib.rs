// ARK_PERF_V58
const fn table() -> [u32;256] {
    let mut t=[0;256]; let mut i=0;
    while i<256 { let mut c=i as u32; let mut j=0;
        while j<8 { c=if c&1!=0 {0xedb88320^(c>>1)} else {c>>1}; j+=1; }
        t[i]=c; i+=1; } t
}
static TABLE:[u32;256]=table();
const CAP:usize=1024*1024;
static mut BUFFER:[u8;CAP]=[0;CAP];
#[no_mangle] pub extern "C" fn scratch_ptr()->*mut u8 { core::ptr::addr_of_mut!(BUFFER).cast::<u8>() }
#[no_mangle] pub extern "C" fn scratch_cap()->usize {CAP}
// Caller copies at most CAP bytes; state is the unfinalized CRC, for chunked data.
#[no_mangle] pub extern "C" fn crc32_update(mut c:u32,n:usize)->u32 {
    if n>CAP { return c; }
    let a=unsafe {core::slice::from_raw_parts(core::ptr::addr_of!(BUFFER).cast::<u8>(),n)};
    for &b in a { c=TABLE[((c^b as u32)&255) as usize]^(c>>8); } c
}
