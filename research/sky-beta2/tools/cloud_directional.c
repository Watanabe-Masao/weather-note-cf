/* Build with libRadtran libsrc_c (see results.md). stdout is the requested
 * sky grid, stderr reports independent hemisphere integrals with --integrate. */
#include "cdisort.h"

static void solve(double tau, double sun, int streams, int integrate) {
    disort_state ds = {0};
    disort_output out = {0};
    const double rad = acos(-1.) / 180.;
    ds.flag.ibcnd = GENERAL_BC;
    ds.flag.brdf_type = BRDF_NONE;
    ds.flag.usrang = ds.flag.lamber = ds.flag.quiet = TRUE;
    ds.flag.intensity_correction = ds.flag.old_intensity_correction = TRUE;
    ds.nstr = streams;
    ds.nmom = 2 * streams;
    ds.nlyr = 1;
    ds.ntau = 2;
    ds.numu = integrate ? 90 : 30;
    ds.nphi = integrate ? 180 : 13;
    c_disort_state_alloc(&ds);
    c_disort_out_alloc(&ds, &out);
    ds.dtauc[0] = tau;
    ds.ssalb[0] = 1.;
    ds.bc.umu0 = sin(sun * rad);
    ds.bc.fbeam = 1. / ds.bc.umu0;
    c_getmom(HENYEY_GREENSTEIN, 0.85, ds.nmom, ds.pmom);
    for (int i = 0; i < ds.numu; ++i)
        ds.umu[i] = -cos((integrate ? i + 0.5 : 3 * i) * rad);
    for (int j = 0; j < ds.nphi; ++j)
        ds.phi[j] = integrate ? j + 0.5 : 15 * j;
    c_disort(&ds, &out);
    double flux = 0.;
    for (int i = 0; i < ds.numu; ++i) {
        for (int j = 0; j < ds.nphi; ++j) {
            /* UU(i+1,2,j+1), diffuse intensity at the lower boundary. */
            double value = out.uu[i + (1 + j * ds.ntau) * ds.numu];
            if (!isfinite(value) || value < 0.) exit(EXIT_FAILURE);
            if (integrate) {
                double theta = (i + 0.5) * rad;
                flux += 2 * value * cos(theta) * sin(theta) * rad * rad;
            } else {
                printf("%g,%g,%d,%d,%.10g\n", tau, sun, 3*i, 15*j, value);
            }
        }
    }
    if (integrate)
        fprintf(stderr, "%g,%g,%.10g,%.10g,%.10g\n", tau, sun, flux,
                out.rad[1].rfldir, out.rad[1].rfldn + out.rad[1].rfldir);
    c_disort_out_free(&ds, &out);
    c_disort_state_free(&ds);
}

int main(int argc, char **argv) {
    int integrate = argc == 3 && strcmp(argv[2], "--integrate") == 0;
    if (argc < 2 || argc > 3 || (argc == 3 && !integrate)) return 1;
    int streams = atoi(argv[1]);
    if (streams < 4 || streams % 2) return 1;
    double depths[] = {1, 3, 10, 30}, elevations[] = {2, 5, 10, 30};
    if (!integrate)
        puts("tau,solar_elevation_deg,view_zenith_deg,relative_azimuth_deg,diffuse_radiance_per_incident_horizontal_flux_sr_inv");
    for (int i = 0; i < 4; ++i)
        for (int j = 0; j < 4; ++j)
            solve(depths[i], elevations[j], streams, integrate);
    return 0;
}
