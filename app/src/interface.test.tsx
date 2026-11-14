import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'

afterEach(() => { cleanup(); localStorage.clear() })

describe('AeroCircuit Studio — Interfaz Profesional Visio-Style', () => {
  it('renderiza la barra superior profesional con título y pestañas Visio', () => {
    render(<App />)
    expect(screen.getByText('AeroCircuit Studio')).toBeTruthy()
    expect(screen.getAllByText(/Proyecto: DEMO/).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Archivo').length).toBeGreaterThan(0)
    expect(screen.getByText('Inicio')).toBeTruthy()
    expect(screen.getByText('Insertar', { selector: '.ribbon-tab' })).toBeTruthy()
    expect(screen.getByText('Biblioteca', { selector: '.ribbon-tab' })).toBeTruthy()
    expect(screen.getByText('Herramientas', { selector: '.ribbon-tab' })).toBeTruthy()
    expect(screen.getByText('Simulación')).toBeTruthy()
    expect(screen.getByText('Ver')).toBeTruthy()
    expect(screen.getByText('Ayuda')).toBeTruthy()
  })

  it('muestra la cinta de herramientas agrupada con estados y controles Visio', () => {
    render(<App />)
    expect(screen.getByText('Portapapeles')).toBeTruthy()
    expect(screen.getByText('Organizar')).toBeTruthy()
    expect(screen.getByText('Transformar')).toBeTruthy()
    expect(screen.getByText('Mostrar')).toBeTruthy()
    expect(screen.getByText('Cuadrícula')).toBeTruthy()
    expect(screen.getByText('Ajustar a cuadrícula')).toBeTruthy()
  })

  it('dispone del panel izquierdo con pestañas Biblioteca, Navegador y Proyecto', () => {
    render(<App />)
    expect(screen.getAllByRole('button', { name: 'Biblioteca' }).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Navegador' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Proyecto' })).toBeTruthy()
  })

  it('muestra el árbol ATA clasificado por niveles y galería de símbolos', () => {
    render(<App />)
    expect(screen.getAllByText(/ATA 24/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Nivel 1/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Nivel 2/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Nivel 3/).length).toBeGreaterThan(0)
  })

  it('dispone de pestañas de hojas técnicas independientes para diferentes niveles', () => {
    render(<App />)
    expect(screen.getAllByText(/Hoja 1/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Hoja 2/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Hoja 3/).length).toBeGreaterThan(0)
  })

  it('contiene inspector lateral derecho y panel inferior de mensajes/validación', () => {
    render(<App />)
    expect(screen.getByText('Propiedades')).toBeTruthy()
    expect(screen.getByText('Sin componente seleccionado')).toBeTruthy()
    expect(screen.queryByText('1000 VA')).toBeNull()
    expect(screen.getAllByText('DEMO — NO VALIDADO PARA MANTENIMIENTO').length).toBeGreaterThan(0)
    expect(screen.getByText('Información')).toBeTruthy()
    expect(screen.getByText(/Mensajes \(0\)/)).toBeTruthy()
    expect(screen.getByText(/Validación \(0\)/)).toBeTruthy()
    expect(screen.getByText(/Referencias \(0\)/)).toBeTruthy()
  })

  it('crea un proyecto vacío e inserta un símbolo desde la biblioteca maestra', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo' }))
    expect(screen.getAllByText('Proyecto nuevo vacío creado').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByText('Resistencia genérica'))
    expect(screen.getAllByText('Resistencia genérica insertado en lienzo').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Navegador' }))
    expect(screen.getByText('Navegador de Componentes')).toBeTruthy()
    expect(screen.getByText('1 elementos en la hoja activa.')).toBeTruthy()
  })

  it('cambia de hoja sin perder los elementos de la hoja anterior', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo' }))
    fireEvent.click(screen.getByText('Resistencia genérica'))
    fireEvent.click(screen.getByTitle('Nueva Hoja Técnica'))
    fireEvent.click(screen.getByRole('button', { name: 'Navegador' }))
    expect(screen.getByText('0 elementos en la hoja activa.')).toBeTruthy()
    fireEvent.click(screen.getByText('Hoja 1'))
    expect(screen.getByText('1 elementos en la hoja activa.')).toBeTruthy()
  })
})
