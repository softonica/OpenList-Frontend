import {
  Badge,
  Box,
  Divider,
  Heading,
  HStack,
  Text,
  VStack,
} from "@hope-ui/solid"
import { For, JSXElement } from "solid-js"
import { useManageTitle } from "~/hooks"

const Code = (props: { children: JSXElement }) => (
  <Box
    as="code"
    fontFamily="$mono"
    fontSize="$sm"
    px="$1"
    py="0.15em"
    rounded="$sm"
    bgColor="$neutral3"
    css={{ wordBreak: "break-word" }}
  >
    {props.children}
  </Box>
)

const CodeBlock = (props: { children: JSXElement }) => (
  <Box
    as="pre"
    w="$full"
    overflowX="auto"
    bgColor="$neutral2"
    p="$3"
    rounded="$md"
    fontFamily="$mono"
    fontSize="$sm"
    css={{ margin: 0, whiteSpace: "pre", lineHeight: 1.6 }}
  >
    {props.children}
  </Box>
)

const Section = (props: {
  step: string
  title: string
  children: JSXElement
}) => (
  <VStack w="$full" alignItems="start" spacing="$3" pt="$2">
    <HStack spacing="$2" alignItems="center">
      <Badge colorScheme="accent" variant="subtle">
        {props.step}
      </Badge>
      <Heading size="lg">{props.title}</Heading>
    </HStack>
    {props.children}
  </VStack>
)

const Bullets = (props: { items: JSXElement[] }) => (
  <Box as="ul" w="$full" pl="$5" css={{ listStyleType: "disc" }}>
    <For each={props.items}>
      {(item) => (
        <Box
          as="li"
          fontSize="$sm"
          color="$neutral11"
          mb="$1"
          css={{ lineHeight: 1.7 }}
        >
          {item}
        </Box>
      )}
    </For>
  </Box>
)

const troubleshooting: {
  symptom: string
  cause: JSXElement
  fix: JSXElement
}[] = [
  {
    symptom: "401 unauthorized",
    cause: "Secret salah",
    fix: (
      <>
        Samakan dengan <Code>encode_worker_secret</Code> lalu restart worker.
      </>
    ),
  },
  {
    symptom: "TLS handshake gagal",
    cause: "CA atau jam tidak sinkron",
    fix: "Perbaiki sertifikat/NTP, jangan pakai --insecure di produksi.",
  },
  {
    symptom: "ffmpeg not found",
    cause: "ffmpeg tidak ada di PATH",
    fix: "Install ffmpeg/ffprobe atau set PATH untuk service.",
  },
  {
    symptom: "Worker online tapi tidak dapat job",
    cause: "Mode masih local",
    fix: (
      <>
        Set <Code>encode_worker_mode=remote</Code> atau <Code>hybrid</Code>.
      </>
    ),
  },
  {
    symptom: "Font hardsub salah",
    cause: "Font tidak ditemukan",
    fix: (
      <>
        Salin font ke folder <Code>fonts</Code> dan cek <Code>fontsdir</Code>.
      </>
    ),
  },
  {
    symptom: "Job gagal NO_SPACE",
    cause: "Work-dir penuh",
    fix: "Pindahkan work-dir ke disk besar atau bersihkan file sementara.",
  },
  {
    symptom: "OOM / job terbunuh",
    cause: "Thread atau concurrency terlalu tinggi",
    fix: (
      <>
        Pakai <Code>--max-concurrent 1</Code> dan turunkan{" "}
        <Code>--max-threads</Code>.
      </>
    ),
  },
  {
    symptom: "Versi worker ditolak",
    cause: "Binary worker lama",
    fix: "Update binary worker ke versi yang sama dengan server.",
  },
  {
    symptom: "Worker mati sendiri",
    cause: "Service berhenti",
    fix: "Cek journalctl (Linux) atau log NSSM/Task Scheduler (Windows).",
  },
]

const About = () => {
  useManageTitle("manage.sidemenu.about")
  return (
    <Box
      w="$full"
      h="$full"
      overflowY="auto"
      px={{ "@initial": "$3", "@md": "$6" }}
      py={{ "@initial": "$4", "@md": "$6" }}
    >
      <VStack w="$full" maxW="960px" mx="auto" alignItems="start" spacing="$5">
        <VStack alignItems="start" spacing="$2">
          <Heading size="2xl">Gofile</Heading>
          <Text fontSize="$sm" color="$neutral11">
            OpenList — kelola file, storage, share, dan tugas encoding dari satu
            panel.
          </Text>
        </VStack>

        <Divider />

        <VStack w="$full" alignItems="start" spacing="$3">
          <HStack spacing="$2" alignItems="center" flexWrap="wrap">
            <Heading size="xl">Remote Encode Worker</Heading>
            <Badge colorScheme="warning" variant="subtle">
              Opsional
            </Badge>
          </HStack>
          <Text fontSize="$sm" color="$neutral11">
            Encoding bisa dijalankan di server ini (local) atau di mesin lain
            (remote). Default-nya server memakai local worker (
            <Code>encode_worker_mode=local</Code>), jadi remote worker hanya
            perlu dipasang bila ingin menambah tenaga encoding.
          </Text>
          <Text fontSize="$sm" color="$neutral11">
            Panduan ini juga tampil di{" "}
            <Code>https://ca.vidku.net/@manage/about</Code>.
          </Text>
        </VStack>

        <Section step="1" title="Prasyarat">
          <Bullets
            items={[
              <>
                Server OpenList sudah berjalan dan fitur encoding aktif (
                <Code>encode_enabled=true</Code>).
              </>,
              "Mesin worker Linux atau Windows, minimal 4 core (disarankan 8 core), RAM 8-16 GB, dan disk kosong yang cukup untuk input + output sementara.",
              <>
                <Code>ffmpeg</Code> dan <Code>ffprobe</Code> versi 5.x/6.x/7.x
                tersedia di <Code>PATH</Code>.
              </>,
              "Worker dapat membuat koneksi outbound HTTPS 443 ke server (ca.vidku.net).",
            ]}
          />
        </Section>

        <Section step="2" title="Ambil secret & aktifkan mode remote">
          <Bullets
            items={[
              <>
                Login admin, buka <b>Settings → Encode → Worker</b>.
              </>,
              <>
                Salin <b>Worker Secret</b> (<Code>encode_worker_secret</Code>).
              </>,
              <>
                Atur <Code>encode_worker_mode</Code>:
                <Bullets
                  items={[
                    <>
                      <Code>local</Code> — hanya server (default).
                    </>,
                    <>
                      <Code>remote</Code> — hanya worker eksternal.
                    </>,
                    <>
                      <Code>hybrid</Code> — server + worker eksternal.
                    </>,
                  ]}
                />
              </>,
              "Jangan bagikan secret. Simpan di environment file atau secret manager, bukan di command history.",
            ]}
          />
        </Section>

        <Section step="3" title="Build / download binary">
          <Text fontSize="$sm" fontWeight="bold">
            Linux (dari source)
          </Text>
          <CodeBlock>{`git clone https://github.com/OpenListTeam/OpenList.git
cd OpenList
go build -o encode-worker ./cmd/encode-worker
sudo install -m 755 encode-worker /opt/openlist/encode-worker`}</CodeBlock>
          <Text fontSize="$sm" fontWeight="bold">
            Windows (PowerShell)
          </Text>
          <CodeBlock>{`go build -o encode-worker.exe .\\cmd\\encode-worker
New-Item -ItemType Directory -Force C:\\OpenList | Out-Null
Copy-Item .\\encode-worker.exe C:\\OpenList\\`}</CodeBlock>
          <Text fontSize="$sm" color="$neutral11">
            Binary <Code>cmd/encode-worker</Code> adalah rencana fase 2. Selama
            belum tersedia, gunakan local worker (default).
          </Text>
        </Section>

        <Section step="4" title="Siapkan folder kerja & font">
          <Text fontSize="$sm" fontWeight="bold">
            Linux
          </Text>
          <CodeBlock>{`sudo mkdir -p /data/encode-temp /opt/openlist/fonts
sudo chown -R openlist:openlist /data/encode-temp /opt/openlist/fonts
# salin font hardsub, mis. Puritan-Bold.ttf ke /opt/openlist/fonts`}</CodeBlock>
          <Text fontSize="$sm" fontWeight="bold">
            Windows
          </Text>
          <CodeBlock>{`New-Item -ItemType Directory -Force D:\\encode-temp | Out-Null
New-Item -ItemType Directory -Force C:\\OpenList\\fonts | Out-Null`}</CodeBlock>
          <Bullets
            items={[
              <>
                <Code>work-dir</Code> harus berada di disk besar dan{" "}
                <b>bukan</b> folder input.
              </>,
              <>
                Letakkan font hardsub di folder <Code>fonts</Code> (
                <Code>/opt/openlist/fonts</Code> atau{" "}
                <Code>C:\OpenList\fonts</Code>).
              </>,
            ]}
          />
        </Section>

        <Section step="5" title="Jalankan manual (tes koneksi)">
          <Text fontSize="$sm" fontWeight="bold">
            Linux/macOS
          </Text>
          <CodeBlock>{`export ENCODE_WORKER_SECRET='<secret-dari-admin>'
/opt/openlist/encode-worker \\
  --master https://ca.vidku.net \\
  --secret "$ENCODE_WORKER_SECRET" \\
  --name pc8core \\
  --work-dir /data/encode-temp \\
  --max-concurrent 1 \\
  --max-threads 8 \\
  --memory-mb 16384`}</CodeBlock>
          <Text fontSize="$sm" fontWeight="bold">
            Windows (PowerShell)
          </Text>
          <CodeBlock>{`$env:ENCODE_WORKER_SECRET = "<secret-dari-admin>"
C:\\OpenList\\encode-worker.exe \`
  --master https://ca.vidku.net \`
  --secret $env:ENCODE_WORKER_SECRET \`
  --name pc8core \`
  --work-dir D:\\encode-temp \`
  --max-concurrent 1 \`
  --max-threads 8 \`
  --memory-mb 16384`}</CodeBlock>
          <Text fontSize="$sm" color="$neutral11">
            Output yang diharapkan:
          </Text>
          <CodeBlock>{`[worker] registered id=... name=pc8core
[worker] heartbeat ok
[worker] waiting for job...`}</CodeBlock>
        </Section>

        <Section step="6" title="Service Linux (systemd)">
          <Text fontSize="$sm">
            <Code>/etc/systemd/system/openlist-encode-worker.service</Code>
          </Text>
          <CodeBlock>{`[Unit]
Description=OpenList Encode Worker
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=openlist
Group=openlist
EnvironmentFile=/etc/openlist/worker.env
ExecStart=/opt/openlist/encode-worker \\
  --master https://ca.vidku.net \\
  --secret \${ENCODE_WORKER_SECRET} \\
  --name pc8core \\
  --work-dir /data/encode-temp \\
  --max-concurrent 1 \\
  --max-threads 8 \\
  --memory-mb 16384
Restart=always
RestartSec=10
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target`}</CodeBlock>
          <Text fontSize="$sm">
            <Code>/etc/openlist/worker.env</Code>
          </Text>
          <CodeBlock>{`ENCODE_WORKER_SECRET=<secret-dari-admin>`}</CodeBlock>
          <CodeBlock>{`sudo chmod 600 /etc/openlist/worker.env
sudo systemctl daemon-reload
sudo systemctl enable --now openlist-encode-worker
sudo journalctl -u openlist-encode-worker -f`}</CodeBlock>
        </Section>

        <Section step="7" title="Service Windows (NSSM / Task Scheduler)">
          <CodeBlock>{`nssm install OpenListEncodeWorker "C:\\OpenList\\encode-worker.exe"
nssm set OpenListEncodeWorker AppParameters "--master https://ca.vidku.net --secret <secret> --name pc8core --work-dir D:\\encode-temp --max-concurrent 1 --max-threads 8 --memory-mb 16384"
nssm set OpenListEncodeWorker AppStdout "C:\\OpenList\\logs\\worker.out.log"
nssm set OpenListEncodeWorker AppStderr "C:\\OpenList\\logs\\worker.err.log"
nssm set OpenListEncodeWorker Start SERVICE_AUTO_START
nssm start OpenListEncodeWorker`}</CodeBlock>
          <Text fontSize="$sm" fontWeight="bold">
            Alternatif Task Scheduler
          </Text>
          <CodeBlock>
            {String.raw`schtasks /Create /TN "OpenListEncodeWorker" /SC ONSTART /RU SYSTEM /TR "\"C:\OpenList\encode-worker.exe\" --master https://ca.vidku.net --secret <secret> --name pc8core --work-dir D:\encode-temp --max-concurrent 1 --max-threads 8 --memory-mb 16384"`}
          </CodeBlock>
        </Section>

        <Section step="8" title="Firewall & TLS">
          <Bullets
            items={[
              "Hanya perlu outbound TCP 443 ke ca.vidku.net.",
              "Tidak perlu membuka port masuk (inbound).",
              "Sertifikat TLS harus valid (CA chain lengkap); jangan pakai --insecure di produksi.",
              "Jam sistem worker harus sinkron dengan NTP.",
            ]}
          />
        </Section>

        <Section step="9" title="Verifikasi worker">
          <Bullets
            items={[
              <>
                Admin → <b>Encode → Workers</b>: worker <Code>pc8core</Code>{" "}
                berstatus <b>online</b>, <Code>max_threads=8</Code>,{" "}
                <Code>memory_mb=16384</Code>, load 0.
              </>,
              <>
                Atau lewat API: <Code>GET /api/admin/encode/workers</Code>{" "}
                dengan header{" "}
                <Code>Authorization: Bearer &lt;admin-token&gt;</Code>.
              </>,
              <>
                Set <Code>encode_worker_mode=remote</Code> (atau{" "}
                <Code>hybrid</Code>).
              </>,
              "Pastikan local worker tidak dobel jika memakai mode remote.",
            ]}
          />
        </Section>

        <Section step="10" title="Tes encode">
          <Bullets
            items={[
              "Taruh file kecil (30-60 detik) di folder input / inbox.",
              "Mulai job dari UI (manual) atau biarkan proses otomatis berjalan.",
              <>
                Pantau status{" "}
                <Code>downloading → encoding → uploading → done</Code> dan log
                worker: <Code>claim job</Code>, <Code>ffmpeg</Code>,{" "}
                <Code>upload result</Code>.
              </>,
              <>
                Cek hasil di storage. Source terhapus secara default (
                <Code>delete_source=true</Code>).
              </>,
            ]}
          />
        </Section>

        <Section step="11" title="Troubleshooting">
          <Box w="$full" overflowX="auto">
            <VStack
              w="$full"
              minW="760px"
              spacing="$1"
              p="$1"
              borderWidth="1px"
              borderColor="$neutral4"
              rounded="$lg"
            >
              <HStack w="$full" spacing="$3" p="$2">
                <Text
                  w="15rem"
                  fontWeight="bold"
                  fontSize="$sm"
                  color="$neutral11"
                >
                  Gejala
                </Text>
                <Text
                  w="12rem"
                  fontWeight="bold"
                  fontSize="$sm"
                  color="$neutral11"
                >
                  Penyebab
                </Text>
                <Text
                  flex="1"
                  fontWeight="bold"
                  fontSize="$sm"
                  color="$neutral11"
                >
                  Solusi
                </Text>
              </HStack>
              <For each={troubleshooting}>
                {(row) => (
                  <HStack
                    w="$full"
                    spacing="$3"
                    p="$2"
                    alignItems="start"
                    borderTopWidth="1px"
                    borderColor="$neutral4"
                  >
                    <Box w="15rem">
                      <Text fontSize="$sm" fontWeight="bold">
                        {row.symptom}
                      </Text>
                    </Box>
                    <Box w="12rem">
                      <Text fontSize="$sm" color="$neutral11">
                        {row.cause}
                      </Text>
                    </Box>
                    <Box flex="1">
                      <Text fontSize="$sm" color="$neutral11">
                        {row.fix}
                      </Text>
                    </Box>
                  </HStack>
                )}
              </For>
            </VStack>
          </Box>
        </Section>

        <Section step="12" title="Update, rotasi, dan revoke">
          <Bullets
            items={[
              "Update: stop service, ganti binary, lalu start kembali. Worker akan melaporkan versi baru.",
              "Rotasi secret: ganti encode_worker_secret, update semua worker, lalu restart worker.",
              "Revoke: hapus worker di admin atau nonaktifkan secret. Job yang sedang berjalan akan dibatalkan dan di-requeue.",
              "Uninstall: stop service, hapus binary/unit, lalu hapus work-dir.",
            ]}
          />
        </Section>

        <Divider />

        <Text fontSize="$xs" color="$neutral11">
          Remote worker bersifat opsional. Default encoding berjalan di server
          dengan local worker. Tutorial ini ditargetkan untuk halaman{" "}
          <Code>/@manage/about</Code>.
        </Text>
      </VStack>
    </Box>
  )
}

export default About
