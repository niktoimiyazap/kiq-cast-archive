package platform

import "testing"

func TestByteRange(t *testing.T) {
	cases := []struct {
		header           string
		start, end       int64
		partial, invalid bool
	}{
		{"", 0, 99, false, false}, {"bytes=0-7", 0, 7, true, false},
		{"bytes=90-", 90, 99, true, false}, {"bytes=-10", 90, 99, true, false},
		{"bytes=90-999", 90, 99, true, false}, {"bytes=-200", 0, 99, true, false},
		{"bytes=100-", 0, 0, false, true}, {"bytes=5-3", 0, 0, false, true},
		{"bytes=0-1,5-9", 0, 0, false, true}, {"bytes=--2", 0, 0, false, true},
	}
	for _, tc := range cases {
		t.Run(tc.header, func(t *testing.T) {
			start, end, partial, err := byteRange(tc.header, 100)
			if (err != nil) != tc.invalid {
				t.Fatalf("unexpected range error: %v", err)
			}
			if err == nil && (start != tc.start || end != tc.end || partial != tc.partial) {
				t.Fatalf("got %d-%d partial=%v", start, end, partial)
			}
		})
	}
}
