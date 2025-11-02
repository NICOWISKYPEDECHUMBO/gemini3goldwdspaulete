// Configuração para PDF.js
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.11.338/pdf.worker.min.js`;

// Mapeamento dos elementos do DOM
const pdfInput = document.getElementById('pdf-input');
const statusDiv = document.getElementById('status');
const listaArquivosUl = document.getElementById('lista-arquivos');
const filtroArquivosInput = document.getElementById('filtro-arquivos');
const nomeArquivoAtivoDiv = document.getElementById('nome-arquivo-ativo');
const textoExtraidoDiv = document.getElementById('texto-extraido');

// NOVO: Mapeamento do botão de limpar lista
const btnLimparLista = document.getElementById('btn-limpar-lista');

// Elementos da Tabela Manual
const tabelaDadosManual = document.getElementById('tabela-dados-manual');
const btnCopiarTabelaManual = document.getElementById('btn-copiar-tabela-manual');
const btnLimparTabelaManual = document.getElementById('btn-limpar-tabela-manual');
const btnAddLinhaManual = document.getElementById('btn-add-linha-manual');
const btnAddColunaManual = document.getElementById('btn-add-coluna-manual');

// Elementos da Tabela Automática
const templateNomeColuna = document.getElementById('template-nome-coluna');
const templateRegex = document.getElementById('template-regex');
const btnAddTemplateColuna = document.getElementById('btn-add-template-coluna');
const tabelaAutomatica = document.getElementById('tabela-automatica');
const btnExecutarExtracao = document.getElementById('btn-executar-extracao');
const btnLimparTabelaAuto = document.getElementById('btn-limpar-tabela-auto');

let arquivosProcessados = {}; // Armazena o estado e o texto de cada arquivo
let arquivoAtivoId = null; // Armazena o ID do arquivo selecionado

// --- 1. LÓGICA DE UPLOAD E PROCESSAMENTO OCR ---

pdfInput.addEventListener('change', async (event) => {
    const files = event.target.files;
    if (files.length === 0) return;
    if (files.length > 50) {
        alert("Você pode carregar no máximo 50 arquivos por vez.");
        return;
    }

    const psmMode = document.getElementById('psm-select').value;
    
    statusDiv.textContent = `Carregando ${files.length} arquivo(s) com modo PSM ${psmMode}...`;
    // Não limpa a lista aqui, permite adicionar mais arquivos
    // listaArquivosUl.innerHTML = ''; 
    // arquivosProcessados = {}; 

    for (const file of files) {
        const fileId = `file-${Date.now()}-${Math.random()}`;
        arquivosProcessados[fileId] = {
            nome: file.name,
            texto: '',
            status: 'processando'
        };
        adicionarArquivoNaLista(fileId);
        processarArquivoPDF(file, fileId, psmMode);
    }
    statusDiv.textContent = `Processamento iniciado para ${files.length} arquivo(s).`;
});

async function processarArquivoPDF(file, fileId, psmMode) {
    try {
        const fileReader = new FileReader();
        fileReader.onload = async (e) => {
            const typedarray = new Uint8Array(e.target.result);
            const pdf = await pdfjsLib.getDocument(typedarray).promise;
            let textoCompleto = '';
            
            for (let i = 1; i <= pdf.numPages; i++) {
                atualizarStatusArquivo(fileId, `Processando pág. ${i}/${pdf.numPages}`, false, false);
                const page = await pdf.getPage(i);
                
                const viewport = page.getViewport({ scale: 3.0 }); 
                
                const canvas = document.createElement('canvas');
                const context = canvas.getContext('2d');
                canvas.height = viewport.height;
                canvas.width = viewport.width;
                
                await page.render({ canvasContext: context, viewport: viewport }).promise;
                
                const { data: { text } } = await Tesseract.recognize(canvas, 'por', { 
                    logger: m => console.log(m),
                    tessedit_pageseg_mode: psmMode 
                });
                textoCompleto += text + '\n\n';
            }
            
            arquivosProcessados[fileId].texto = textoCompleto;
            arquivosProcessados[fileId].status = 'concluido';
            atualizarStatusArquivo(fileId, 'Concluído', true, false); // Concluido = true
        };
        fileReader.readAsArrayBuffer(file);
    } catch (error) {
        console.error(`Erro ao processar ${file.name}:`, error);
        arquivosProcessados[fileId].status = 'erro';
        atualizarStatusArquivo(fileId, 'Erro', false, true); // Erro = true
    }
}

// --- 2. GERENCIAMENTO DA INTERFACE (UI) ---

// NOVO: Event listener para o botão de Limpar Lista
btnLimparLista.addEventListener('click', () => {
    if (confirm("Tem certeza que deseja limpar TODOS os arquivos da lista?")) {
        arquivosProcessados = {};
        listaArquivosUl.innerHTML = '';
        arquivoAtivoId = null;
        
        // Limpa a caixa de texto
        nomeArquivoAtivoDiv.textContent = 'Selecione um arquivo para ver o texto.';
        textoExtraidoDiv.innerHTML = '<p class="placeholder">O texto do documento selecionado aparecerá aqui...</p>';
        
        // Reseta o status
        statusDiv.textContent = "Nenhum arquivo selecionado.";
        
        // Permite carregar os mesmos arquivos novamente
        pdfInput.value = null; 
    }
});


function adicionarArquivoNaLista(fileId) {
    const arquivo = arquivosProcessados[fileId];
    const li = document.createElement('li');
    li.dataset.fileId = fileId;
    
    // MUDANÇA: Adiciona o ícone (emoji) de "processando"
    li.innerHTML = `
        <span class="nome-arquivo">
            <span class="icon-status">🔄</span>
            ${arquivo.nome}
        </span>
        <span class="status-ocr processando">Pendente</span>
    `;
    
    li.addEventListener('click', () => exibirTextoDoArquivo(fileId));
    listaArquivosUl.appendChild(li);
}

// MUDANÇA: Função atualizada para receber status de concluido e erro
function atualizarStatusArquivo(fileId, mensagem, concluido = false, erro = false) {
    const li = listaArquivosUl.querySelector(`[data-file-id="${fileId}"]`);
    if (!li) return;
    
    const statusSpan = li.querySelector('.status-ocr');
    const iconSpan = li.querySelector('.icon-status'); // Pega o ícone
    
    statusSpan.textContent = mensagem;

    if (concluido) {
        statusSpan.classList.remove('processando');
        statusSpan.classList.add('concluido');
        iconSpan.textContent = '😊'; // <--- SORRI!
    } else if (erro) {
        statusSpan.classList.remove('processando');
        statusSpan.classList.add('erro');
        iconSpan.textContent = '❌'; // <--- ERRO!
    } else {
        // Apenas atualiza a mensagem, mantém o ícone de processando
        iconSpan.textContent = '🔄';
    }
}


function exibirTextoDoArquivo(fileId) {
    arquivoAtivoId = fileId; // Armazena o ID do arquivo ativo
    const arquivo = arquivosProcessados[fileId];
    
    document.querySelectorAll('#lista-arquivos li').forEach(item => item.classList.remove('active'));
    listaArquivosUl.querySelector(`[data-file-id="${fileId}"]`).classList.add('active');
    
    nomeArquivoAtivoDiv.textContent = arquivo.nome;
    if (arquivo.status === 'concluido') {
        textoExtraidoDiv.innerHTML = `<p>${arquivo.texto.replace(/\n/g, '<br>')}</p>`;
    } else if (arquivo.status === 'processando') {
        textoExtraidoDiv.innerHTML = `<p class="placeholder">O arquivo ainda está sendo processado...</p>`;
    } else {
        textoExtraidoDiv.innerHTML = `<p class="placeholder">Ocorreu um erro ao processar este arquivo.</p>`;
    }
}

filtroArquivosInput.addEventListener('keyup', () => {
    const filtro = filtroArquivosInput.value.toLowerCase();
    document.querySelectorAll('#lista-arquivos li').forEach(li => {
        const nomeArquivo = li.querySelector('.nome-arquivo').textContent.toLowerCase();
        li.style.display = nomeArquivo.includes(filtro) ? 'flex' : 'none';
    });
});

// --- 3. LÓGICA DA TABELA MANUAL ---
// (Nenhuma mudança nesta seção)

let textoSelecionadoManual = '';
textoExtraidoDiv.addEventListener('mouseup', () => {
    const selecao = window.getSelection().toString().trim();
    if (selecao) textoSelecionadoManual = selecao;
});

tabelaDadosManual.addEventListener('click', (event) => {
    const cell = event.target;
    if (cell.tagName === 'TD' && cell.isContentEditable && textoSelecionadoManual) {
        cell.textContent = textoSelecionadoManual;
        textoSelecionadoManual = ''; 
        window.getSelection().removeAllRanges();
    }
});

btnLimparTabelaManual.addEventListener('click', () => {
    if (confirm("Limpar todos os dados da TABELA MANUAL?")) {
        tabelaDadosManual.querySelectorAll('td').forEach(cell => { cell.textContent = ''; });
    }
});

btnCopiarTabelaManual.addEventListener('click', () => {
    let csvContent = '';
    tabelaDadosManual.querySelectorAll('tr').forEach(row => {
        const cols = row.querySelectorAll('th, td');
        const rowData = Array.from(cols).map(col => `"${col.textContent.replace(/"/g, '""')}"`).join(',');
        csvContent += rowData + '\r\n';
    });
    navigator.clipboard.writeText(csvContent).then(() => alert("Tabela MANUAL copiada (CSV)!"));
});

btnAddLinhaManual.addEventListener('click', () => {
    const tbody = tabelaDadosManual.querySelector('tbody');
    const novaLinha = tbody.insertRow(); 
    const numColunas = tabelaDadosManual.querySelector('thead tr').childElementCount;
    for(let i = 0; i < numColunas; i++) {
        novaLinha.insertCell().contentEditable = "true";
    }
});

btnAddColunaManual.addEventListener('click', () => {
    const theadRow = tabelaDadosManual.querySelector('thead tr');
    const novoTh = document.createElement('th');
    novoTh.contentEditable = "true";
    novoTh.textContent = "Nova Coluna";
    theadRow.appendChild(novoTh);
    
    tabelaDadosManual.querySelectorAll('tbody tr').forEach(row => {
        row.insertCell().contentEditable = "true";
    });
});


// --- 4. LÓGICA DA TABELA AUTOMÁTICA (REGEX) ---
// (Nenhuma mudança nesta seção)

btnAddTemplateColuna.addEventListener('click', () => {
    const nome = templateNomeColuna.value.trim();
    const regex = templateRegex.value.trim();

    if (nome === '' || regex === '') {
        alert("Preencha o Nome da Coluna e o Padrão de Busca (Regex).");
        return;
    }

    let thead = tabelaAutomatica.querySelector('thead');
    if (!thead) {
        thead = document.createElement('thead');
        tabelaAutomatica.appendChild(thead);
        thead.innerHTML = '<tr></tr>';
    }
    const th = document.createElement('th');
    th.textContent = nome;
    th.dataset.regex = regex; 
    thead.querySelector('tr').appendChild(th);

    templateNomeColuna.value = '';
    templateRegex.value = '';
});

btnExecutarExtracao.addEventListener('click', () => {
    if (!arquivoAtivoId || arquivosProcessados[arquivoAtivoId].status !== 'concluido') {
        alert("Selecione um arquivo processado (com status 'Concluído') para executar a extração.");
        return;
    }

    const texto = arquivosProcessados[arquivoAtivoId].texto;
    const colunasTemplate = tabelaAutomatica.querySelectorAll('thead th');
    
    if (colunasTemplate.length === 0) {
        alert("Adicione pelo menos uma coluna ao template primeiro.");
        return;
    }

    let tbody = tabelaAutomatica.querySelector('tbody');
    if (!tbody) {
        tbody = document.createElement('tbody');
        tabelaAutomatica.appendChild(tbody);
    }
    const novaLinha = tbody.insertRow();

    colunasTemplate.forEach(th => {
        const regexPattern = th.dataset.regex;
        let resultado = 'Não encontrado';
        
        try {
            // Adicionado 's' (dotall) para que '.' inclua quebras de linha
            // Adicionado 'i' (case-insensitive)
            const regex = new RegExp(regexPattern, 'is'); 
            const match = texto.match(regex);
            
            if (match) {
                // Se houver grupo de captura (parênteses), usa o grupo 1. Senão, usa o match inteiro.
                resultado = match[1] ? match[1].trim() : match[0].trim();
            }
        } catch (e) {
            console.error("Regex inválido:", regexPattern, e);
            resultado = 'Erro no Regex';
        }
        
        novaLinha.insertCell().textContent = resultado;
    });
});

btnLimparTabelaAuto.addEventListener('click', () => {
    if (confirm("Limpar todos os DADOS da tabela automática? (O template será mantido)")) {
        const tbody = tabelaAutomatica.querySelector('tbody');
        if (tbody) tbody.innerHTML = '';
    }
});